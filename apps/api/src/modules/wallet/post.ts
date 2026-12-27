import { randomUUIDv7 } from "node:crypto";

import type { Currency } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import { LedgerDefect, refusePosting } from "./errors.ts";
import { checkPostings, type Kind, KINDS, type PostableKind, type Posting } from "./kinds.ts";
import { type Balances, type LockedWallet, lockWallet, toNumber } from "./wallets.ts";

/** What caused a transaction, by its identifier in the module that owns it. */
type Reference =
  | { readonly type: "game_session"; readonly id: string; readonly gameId: string }
  | {
      readonly type: "tournament" | "item" | "grant" | "exchange" | "day" | "account" | "command";
      readonly id: string;
    };

type PostableReference = Exclude<Reference, { readonly type: "account" | "command" }>;

export interface LedgerEntry<
  AnyKind extends Kind = PostableKind,
  AnyReference extends Reference = PostableReference,
> {
  /** Unique over all operations, forever. Without personal data. */
  readonly key: string;
  readonly kind: AnyKind;
  readonly reference: AnyReference;
  readonly postings: readonly Posting[];
}

export interface Posted {
  readonly transactionId: string;
  /** The key was used before with the same content. Nothing changed now, and the balances are those of the first time. */
  readonly replayed: boolean;
  /** The currencies that the transaction changed for the player. */
  readonly balancesAfter: Partial<Balances>;
}

const MAX_LENGTH = 200;

/** The function for other modules, which cannot post what only the wallet decides. */
export function createPost(clock: () => Date) {
  return (tx: Transaction, entry: LedgerEntry): Promise<Posted> => {
    const { kind, reference } = entry;
    if (KINDS[kind].isInternal || ["account", "command"].includes(reference.type)) {
      throw new LedgerDefect("invalid_transaction", kind, "Only the wallet posts this");
    }
    return postTransaction(tx, clock, entry);
  };
}

/**
 * Records one transaction and changes the balances with it, as a part of the transaction of its caller. Everything that is refused
 * is refused before anything is written, except for an escrow that does not cover its payment.
 */
// [impl:wallet/fr-006#1]
export async function postTransaction(
  tx: Transaction,
  clock: () => Date,
  entry: LedgerEntry<Kind, Reference>,
): Promise<Posted> {
  checkEntry(entry);
  const wallet = await lockWalletOf(tx, entry);
  const earlier = await findByKey(tx, entry.key);
  if (earlier !== undefined) return replay(earlier, entry);
  // The lock is held, so nobody can change these balances before the caller commits.
  const change = wallet && planChange(wallet, entry);
  const transactionId = await insertTransaction(tx, entry, { change, createdAt: clock() });
  if (transactionId === undefined) {
    // A transaction of somebody else took the key since it was looked for, and is committed by now.
    const other = await findByKey(tx, entry.key);
    if (other === undefined) throw new Error("The key of a transaction is taken, but not there");
    return replay(other, entry);
  }
  const balancesAfter = change?.balancesAfter ?? {};
  await insertPostings(tx, transactionId, entry.postings, balancesAfter);
  if (change !== undefined) await updateWallet(tx, change);
  // An escrow only has beads, so there is at most one movement of it.
  const escrow = entry.postings.find((posting) => posting.side === "escrow");
  if (escrow !== undefined) await changeEscrow(tx, escrow, entry.kind);
  return { transactionId, replayed: false, balancesAfter };
}

type OwnedWallet = LockedWallet & { readonly accountId: string };

/** The wallet of the player whom the transaction concerns, or nothing if it concerns nobody. */
async function lockWalletOf(
  tx: Transaction,
  { kind, postings }: LedgerEntry<Kind, Reference>,
): Promise<OwnedWallet | undefined> {
  const own = postings.find((posting) => posting.side === "player");
  if (own === undefined) return undefined;
  const wallet = await lockWallet(tx, own.accountId);
  if (wallet === undefined) {
    throw new LedgerDefect("invalid_transaction", kind, "There is no wallet for this account");
  }
  return { ...wallet, accountId: own.accountId };
}

/** What a transaction makes out of a wallet. */
interface WalletChange {
  readonly accountId: string;
  readonly sequence: number;
  readonly balancesAfter: Partial<Balances>;
}

function planChange(
  wallet: OwnedWallet,
  { kind, postings }: LedgerEntry<Kind, Reference>,
): WalletChange {
  if (wallet.isClosed) throw refusePosting("wallet_closed", kind);
  const balancesAfter: Partial<Record<Currency, number>> = {};
  for (const { side, currency, amount } of postings) {
    if (side === "player") balancesAfter[currency] = addTo(wallet[currency], amount, kind);
  }
  return { accountId: wallet.accountId, sequence: wallet.lastSequence + 1, balancesAfter };
}

async function updateWallet(
  tx: Transaction,
  { accountId, sequence, balancesAfter }: WalletChange,
): Promise<void> {
  await tx
    .updateTable("platform.wallet")
    .set({ ...balancesAfter, last_sequence: sequence })
    .where("account_id", "=", accountId)
    .execute();
}

function checkEntry({ key, kind, reference, postings }: LedgerEntry<Kind, Reference>): void {
  checkPostings(kind, postings);
  const texts = [key, reference.id];
  if (reference.type === "game_session") texts.push(reference.gameId);
  if (texts.some((text) => text.length === 0 || text.length > MAX_LENGTH)) {
    throw new LedgerDefect("invalid_transaction", kind, "The key or the reference is not valid");
  }
}

// [impl:wallet/fr-004#1]
function addTo(balance: number, amount: number, kind: Kind): number {
  const after = balance + amount;
  if (after < 0) throw refusePosting("insufficient_balance", kind);
  if (!Number.isSafeInteger(after)) {
    throw new LedgerDefect("invalid_transaction", kind, "The balance would be too large");
  }
  return after;
}

interface RecordedTransaction {
  readonly id: string;
  readonly content: string;
  readonly balancesAfter: Partial<Balances>;
}

async function findByKey(tx: Transaction, key: string): Promise<RecordedTransaction | undefined> {
  const rows = await tx
    .selectFrom("platform.ledger_transaction as recorded")
    .innerJoin("platform.ledger_posting as posting", "posting.transaction_id", "recorded.id")
    .select([
      "recorded.id",
      "recorded.kind",
      "recorded.reference_type",
      "recorded.reference_id",
      "recorded.game_id",
      "posting.side",
      "posting.currency",
      "posting.amount",
      "posting.balance_after",
      sql<string | null>`coalesce(posting.account_id, posting.tournament_id)`.as("owner"),
    ])
    .where("recorded.key", "=", key)
    .execute();
  const [first] = rows;
  if (first === undefined) return undefined;
  return {
    id: first.id,
    content: describeContent(
      [first.kind, first.reference_type, first.reference_id, first.game_id],
      rows.map(({ side, currency, amount, owner }) => [side, currency, toNumber(amount), owner]),
    ),
    balancesAfter: Object.fromEntries(
      rows.flatMap(({ currency, balance_after: balance }) =>
        balance === null ? [] : [[currency, toNumber(balance)]],
      ),
    ),
  };
}

/** Returns the first result of a key, or refuses if it was used for something else. */
// [impl:wallet/fr-007#1]
function replay(
  { id, content, balancesAfter }: RecordedTransaction,
  { kind, reference, postings }: LedgerEntry<Kind, Reference>,
): Posted {
  const asked = describeContent(
    [
      kind,
      reference.type,
      reference.id,
      reference.type === "game_session" ? reference.gameId : null,
    ],
    postings.map((posting) => [
      posting.side,
      posting.currency,
      posting.amount,
      readOwner(posting)?.toLowerCase() ?? null,
    ]),
  );
  if (asked !== content) throw refusePosting("idempotency_conflict", kind);
  return { transactionId: id, replayed: true, balancesAfter };
}

/** One text for the same content, in whatever order the postings are. */
function describeContent(
  head: readonly (string | null)[],
  postings: readonly (readonly (string | number | null)[])[],
): string {
  return JSON.stringify([head, postings.map((posting) => JSON.stringify(posting)).toSorted()]);
}

function readOwner(posting: Posting): string | undefined {
  if (posting.side === "player") return posting.accountId;
  return posting.side === "escrow" ? posting.tournamentId : undefined;
}

/** Returns the new identifier, or nothing if the key exists. It waits for another transaction that is using the key now. */
async function insertTransaction(
  tx: Transaction,
  { key, kind, reference, postings }: LedgerEntry<Kind, Reference>,
  { change, createdAt }: { readonly change: WalletChange | undefined; readonly createdAt: Date },
): Promise<string | undefined> {
  const inserted = await tx
    .insertInto("platform.ledger_transaction")
    .values({
      id: randomUUIDv7(),
      key,
      kind,
      account_id: change?.accountId ?? null,
      sequence: change?.sequence ?? null,
      reference_type: reference.type,
      reference_id: reference.id,
      game_id: reference.type === "game_session" ? reference.gameId : null,
      posting_count: postings.length,
      created_at: createdAt,
    })
    .onConflict((conflict) => conflict.column("key").doNothing())
    .returning("id")
    .executeTakeFirst();
  return inserted?.id;
}

async function insertPostings(
  tx: Transaction,
  transactionId: string,
  postings: readonly Posting[],
  balancesAfter: Partial<Balances>,
): Promise<void> {
  await tx
    .insertInto("platform.ledger_posting")
    .values(
      postings.map((posting, index) => ({
        transaction_id: transactionId,
        position: index + 1,
        side: posting.side,
        currency: posting.currency,
        amount: posting.amount,
        account_id: posting.side === "player" ? posting.accountId : null,
        tournament_id: posting.side === "escrow" ? posting.tournamentId : null,
        balance_after: posting.side === "player" ? (balancesAfter[posting.currency] ?? null) : null,
      })),
    )
    .execute();
}

/** An escrow that pays more than it holds is a defect of the tournament, and no answer for a player. */
async function changeEscrow(
  tx: Transaction,
  { tournamentId, amount }: Extract<Posting, { side: "escrow" }>,
  kind: Kind,
): Promise<void> {
  if (amount > 0) {
    await tx
      .insertInto("platform.ledger_escrow")
      .values({ tournament_id: tournamentId, beads: amount })
      .onConflict((conflict) =>
        conflict.column("tournament_id").doUpdateSet({
          beads: sql`ledger_escrow.beads + excluded.beads`,
        }),
      )
      .execute();
    return;
  }
  const { numUpdatedRows } = await tx
    .updateTable("platform.ledger_escrow")
    .set({ beads: sql`beads + ${amount}` })
    .where("tournament_id", "=", tournamentId)
    .where("beads", ">=", String(-amount))
    .executeTakeFirst();
  if (numUpdatedRows === 0n) {
    throw new LedgerDefect("insufficient_balance", kind, "The escrow does not cover the payment");
  }
}

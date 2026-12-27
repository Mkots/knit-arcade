import { type Currency, commandReasonSchema } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import { Refusal } from "../../refusal.ts";
import type { Posting } from "./kinds.ts";
import { type Posted, postTransaction } from "./post.ts";
import { lockWallet, toNumber } from "./wallets.ts";

const MAX_ADJUSTMENT = 10_000;
const PAGE_SIZE = 50;
const KEY_PREFIX = "admin:";

interface Adjustment {
  readonly accountId: string;
  readonly currency: Currency;
  /** Positive to add, negative to remove. */
  readonly amount: number;
  readonly reason: string;
  /** The key of the command, starting with `admin:`. */
  readonly key: string;
  readonly actor: { readonly administratorId: string };
}

type AdjustmentResult =
  | {
      readonly status: "done";
      readonly transactionId: string;
      readonly currency: Currency;
      readonly balanceAfter: number;
    }
  | { readonly status: "refused"; readonly code: string };

const refused = (code: string): AdjustmentResult => ({ status: "refused", code });

// [impl:wallet/fr-015#1]
/**
 * Corrects one balance on behalf of an administrator, whose right the administrative API has checked. A refusal is final and has
 * changed nothing, so the caller can record it in the same transaction.
 */
export function createAdjustBalance(clock: () => Date) {
  return async (tx: Transaction, adjustment: Adjustment): Promise<AdjustmentResult> => {
    const { accountId, currency, amount, key, actor } = adjustment;
    const reason = commandReasonSchema.safeParse(adjustment.reason);
    const isAllowed =
      Number.isInteger(amount) && amount !== 0 && Math.abs(amount) <= MAX_ADJUSTMENT;
    if (!reason.success || !isAllowed) return refused("invalid_request");
    if ((await lockWallet(tx, accountId)) === undefined) return refused("not_found");

    const postings: Posting[] = [
      { side: amount > 0 ? "issuance" : "sink", currency, amount: -amount },
      { side: "player", accountId, currency, amount },
    ];
    let posted: Posted;
    try {
      posted = await postTransaction(tx, clock, {
        key,
        kind: "admin_adjustment",
        reference: { type: "command", id: key.replace(KEY_PREFIX, "") },
        postings,
      });
    } catch (error) {
      // The ledger refuses before it writes anything.
      if (error instanceof Refusal) return refused(error.code);
      throw error;
    }
    const { transactionId, replayed, balancesAfter } = posted;
    const correction = { administratorId: actor.administratorId, reason: reason.data };
    if (!replayed) {
      await tx
        .insertInto("platform.wallet_correction")
        .values({
          transaction_id: transactionId,
          administrator_id: correction.administratorId,
          reason: correction.reason,
        })
        .execute();
    } else if (!(await isSameCorrection(tx, transactionId, correction))) {
      return refused("idempotency_conflict");
    }
    return { status: "done", transactionId, currency, balanceAfter: balancesAfter[currency] ?? 0 };
  };
}

async function isSameCorrection(
  tx: Transaction,
  transactionId: string,
  { administratorId, reason }: { readonly administratorId: string; readonly reason: string },
): Promise<boolean> {
  const row = await tx
    .selectFrom("platform.wallet_correction")
    .select(["administrator_id", "reason"])
    .where("transaction_id", "=", transactionId)
    .executeTakeFirst();
  // The reason was erased with the account, and cannot be compared any more.
  const isSameReason = row?.reason === null || row?.reason === reason;
  return row?.administrator_id === administratorId.toLowerCase() && isSameReason;
}

interface TransactionSearch {
  readonly accountId: string;
  /** Days in UTC such as `2027-01-31`, both included. */
  readonly from?: string | undefined;
  readonly to?: string | undefined;
  readonly kind?: string | undefined;
  readonly referenceId?: string | undefined;
  /** The number of the last transaction of the page before. */
  readonly after?: number | undefined;
}

/** One amount of a transaction. The entries of one transaction follow each other. */
interface AdminEntry {
  readonly id: string;
  readonly kind: string;
  readonly key: string;
  readonly at: string;
  readonly currency: Currency;
  readonly amount: number;
  readonly balanceAfter: number;
  readonly reference: { readonly type: string; readonly id: string };
  readonly administratorId: string | null;
  readonly reason: string | null;
}

type AdminPage =
  | {
      readonly status: "found";
      readonly entries: readonly AdminEntry[];
      readonly next: number | null;
    }
  | { readonly status: "refused"; readonly code: "not_found" };

// [impl:wallet/fr-016#1]
/** Up to 50 transactions with everything that is recorded, the newest first, also of a blocked or deleted account. */
export async function transactionsForAdmin(
  tx: Transaction,
  { accountId, from, to, kind, referenceId, after }: TransactionSearch,
): Promise<AdminPage> {
  const wallet = await tx
    .selectFrom("platform.wallet")
    .select("account_id")
    .where("account_id", "=", accountId)
    .executeTakeFirst();
  if (wallet === undefined) return { status: "refused", code: "not_found" };

  // First the transactions and then their postings, so that the limit never separates the two amounts of one.
  let search = tx
    .selectFrom("platform.ledger_transaction")
    .selectAll()
    .where("account_id", "=", accountId)
    .orderBy("sequence", "desc")
    .limit(PAGE_SIZE + 1);
  if (from !== undefined) search = search.where("created_at", ">=", startOfDay(from));
  if (to !== undefined) search = search.where("created_at", "<", startOfDay(to, 1));
  if (kind !== undefined) search = search.where("kind", "=", kind);
  if (referenceId !== undefined) search = search.where("reference_id", "=", referenceId);
  if (after !== undefined) search = search.where("sequence", "<", String(after));
  const found = await search.execute();
  const page = found.slice(0, PAGE_SIZE);
  const last = found.length > PAGE_SIZE ? page.at(-1)?.sequence : undefined;
  return {
    status: "found",
    entries: await readAdminEntries(
      tx,
      page.map(({ id }) => id),
    ),
    next: last === undefined || last === null ? null : toNumber(last),
  };
}

async function readAdminEntries(tx: Transaction, ids: readonly string[]): Promise<AdminEntry[]> {
  if (ids.length === 0) return [];
  const rows = await tx
    .selectFrom("platform.ledger_transaction as recorded")
    .innerJoin("platform.ledger_posting as posting", "posting.transaction_id", "recorded.id")
    .leftJoin(
      "platform.wallet_correction as correction",
      "correction.transaction_id",
      "recorded.id",
    )
    .select([
      "recorded.id",
      "recorded.kind",
      "recorded.key",
      "recorded.created_at",
      "recorded.reference_type",
      "recorded.reference_id",
      "posting.currency",
      "posting.amount",
      "posting.balance_after",
      "correction.administrator_id",
      "correction.reason",
    ])
    .where("recorded.id", "in", ids)
    .where("posting.side", "=", "player")
    .orderBy("recorded.sequence", "desc")
    .orderBy("posting.position")
    .execute();
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    key: row.key,
    at: row.created_at.toISOString(),
    currency: row.currency === "beads" ? "beads" : "stitches",
    amount: toNumber(row.amount),
    balanceAfter: toNumber(row.balance_after ?? "0"),
    reference: { type: row.reference_type, id: row.reference_id },
    administratorId: row.administrator_id,
    reason: row.reason,
  }));
}

/** The first instant of a day in UTC, or of the day after it. */
function startOfDay(day: string, daysLater = 0) {
  return sql<Date>`((${day}::date + ${daysLater}::integer)::timestamp at time zone 'UTC')`;
}

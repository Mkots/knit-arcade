import type { Currency, WalletEntry } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";

import { toNumber } from "./wallets.ts";

const PAGE_SIZE = 20;
const FALLBACK_LOCALE = "en";

/** A name in every language that exists. */
type LocalizedName = Readonly<Record<string, string>>;
type SubjectType = NonNullable<WalletEntry["subject"]>["type"];

/** Reads names by their identifiers. Unknown ones are missing. */
type ReadNames = (
  tx: Transaction,
  ids: readonly string[],
) => Promise<ReadonlyMap<string, LocalizedName>>;

/** The names of what transactions are about. The modules that own them are passed in as they come into existence. */
export type SubjectNames = Readonly<Partial<Record<SubjectType, ReadNames>>>;

interface HistorySearch {
  readonly accountId: string;
  readonly currency?: Currency | undefined;
  /** Only transactions with a lower number. */
  readonly before?: number | undefined;
}

export interface HistoryPage {
  /** Without the names yet. */
  readonly items: readonly WalletEntry[];
  /** The number of the last transaction, if there are more after it. */
  readonly nextCursor: string | null;
}

/**
 * Reads one page, the newest first. The number of a transaction in its wallet is given under a lock and never changes, so the pages
 * neither repeat nor miss an entry while new ones arrive.
 */
// [impl:wallet/fr-013#1]
export async function readHistory(tx: Transaction, search: HistorySearch): Promise<HistoryPage> {
  // One more than a page has, to know whether there is another page.
  const rows = await readEntries(tx, search, PAGE_SIZE + 1);
  const page = rows.slice(0, PAGE_SIZE);
  return {
    items: page.map(({ entry }) => entry),
    nextCursor: rows.length > PAGE_SIZE ? (page.at(-1)?.sequence ?? null) : null,
  };
}

/** All transactions of a player, the newest first, for the export of the account. */
export async function readWholeHistory(
  tx: Transaction,
  accountId: string,
): Promise<readonly WalletEntry[]> {
  return (await readEntries(tx, { accountId })).map(({ entry }) => entry);
}

async function readEntries(
  tx: Transaction,
  { accountId, currency, before }: HistorySearch,
  limit?: number,
): Promise<{ readonly sequence: string; readonly entry: WalletEntry }[]> {
  const selected = tx
    .selectFrom("platform.ledger_transaction as recorded")
    .select([
      "recorded.id",
      "recorded.sequence",
      "recorded.kind",
      "recorded.created_at",
      "recorded.reference_type",
      "recorded.reference_id",
      "recorded.game_id",
    ])
    .where("recorded.account_id", "=", accountId)
    .$if(before !== undefined, (query) => query.where("recorded.sequence", "<", String(before)))
    .$if(currency !== undefined, (query) =>
      query.where((entry) =>
        entry.exists(
          entry
            .selectFrom("platform.ledger_posting as changed")
            .select("changed.position")
            .whereRef("changed.transaction_id", "=", "recorded.id")
            .where("changed.side", "=", "player")
            .where("changed.currency", "=", currency ?? ""),
        ),
      ),
    )
    .orderBy("recorded.sequence", "desc")
    .$if(limit !== undefined, (query) => query.limit(limit ?? 0));

  const rows = await tx
    .selectFrom(selected.as("entry"))
    .innerJoin("platform.ledger_posting as posting", "posting.transaction_id", "entry.id")
    .selectAll("entry")
    .select(["posting.currency", "posting.amount", "posting.balance_after"])
    .where("posting.side", "=", "player")
    .$if(currency !== undefined, (query) => query.where("posting.currency", "=", currency ?? ""))
    .orderBy("entry.sequence", "desc")
    .orderBy("posting.currency")
    .execute();

  return [...Map.groupBy(rows, ({ id }) => id).values()].flatMap((postings) => {
    const [first] = postings;
    if (first === undefined) return [];
    const entry: WalletEntry = {
      id: first.id,
      kind: first.kind,
      createdAt: first.created_at.toISOString(),
      amounts: postings.map((posting) => ({
        currency: posting.currency === "beads" ? "beads" : "stitches",
        amount: toNumber(posting.amount),
        balanceAfter: toNumber(posting.balance_after ?? "0"),
      })),
      subject: findSubject(first),
    };
    return [{ sequence: first.sequence ?? "0", entry }];
  });
}

function findSubject(row: {
  readonly reference_type: string;
  readonly reference_id: string;
  readonly game_id: string | null;
}): WalletEntry["subject"] {
  const { reference_type: type, reference_id: id, game_id: gameId } = row;
  if (gameId !== null) return { type: "game", id: gameId, name: null };
  if (type === "tournament" || type === "item") return { type, id, name: null };
  return null;
}

/** Adds the names in a language, or otherwise in English. An entry whose name is not known stays without one. */
export async function nameSubjects(
  tx: Transaction,
  names: SubjectNames,
  { items, locale }: { readonly items: readonly WalletEntry[]; readonly locale: string },
): Promise<WalletEntry[]> {
  const idsByType = Map.groupBy(
    items.flatMap(({ subject }) => (subject === null ? [] : [subject])),
    ({ type }) => type,
  );
  const found = new Map<SubjectType, ReadonlyMap<string, LocalizedName>>();
  for (const [type, subjects] of idsByType) {
    const ids = [...new Set(subjects.map(({ id }) => id))];
    // One connection reads them one after the other.
    // oxlint-disable-next-line eslint/no-await-in-loop
    found.set(type, (await names[type]?.(tx, ids)) ?? new Map());
  }
  return items.map((item) => {
    if (item.subject === null) return item;
    const name = found.get(item.subject.type)?.get(item.subject.id) ?? {};
    // The language comes from a request, and may be anything.
    const language = Object.hasOwn(name, locale) ? locale : FALLBACK_LOCALE;
    return { ...item, subject: { ...item.subject, name: name[language] ?? null } };
  });
}

/** The history never fails because of a name. */
export async function nameSubjectsIfPossible(
  read: () => Promise<WalletEntry[]>,
  items: readonly WalletEntry[],
  logger: Logger,
): Promise<readonly WalletEntry[]> {
  try {
    return await read();
  } catch (error) {
    logger.warn({ err: error }, "the names for a history cannot be read");
    return items;
  }
}

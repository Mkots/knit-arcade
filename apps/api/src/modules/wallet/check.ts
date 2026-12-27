import type { Database, Transaction } from "@knit-arcade/database";
import { sql } from "kysely";
import type { Logger } from "pino";

import { toDay } from "../../utc-day.ts";
import { toNumber } from "./wallets.ts";

const HOUR_MS = 60 * 60 * 1000;
const DUE_AFTER_MS = 3 * HOUR_MS;
/** A check that is still missing now needs a person. */
const MISSING_AFTER_MS = 4 * HOUR_MS;
const LOOK_EVERY_MS = 60 * 1000;
const KEEP_DAYS = 400;
const MAX_STORED = 100;

interface CheckOptions {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
  readonly reportError: (error: unknown, id: string) => void;
}

interface Difference {
  readonly side: string;
  /** The account, or the tournament of an escrow. Without one, the sums of the whole ledger differ. */
  readonly id: string | null;
  readonly currency: string;
  /** What the history adds up to. */
  readonly expected: number;
  readonly found: number;
}

interface Books {
  readonly checkedBalances: number;
  readonly differences: readonly Difference[];
  /** The value that players and escrows have. */
  readonly circulation: Readonly<Record<string, number>>;
}

interface BooksCheck {
  /** Looks every minute whether the check of the day is due, and first of all now. */
  readonly start: () => void;
  readonly stop: () => Promise<void>;
  /** Checks if the check of this day is due and missing. */
  readonly runIfDue: () => Promise<void>;
}

/** Compares every balance with its history once a day. It has no way to change either of them. */
export function createBooksCheck(options: CheckOptions): BooksCheck {
  const { clock, logger, reportError } = options;
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> = Promise.resolve();
  let alarmedDay: string | undefined;

  const runIfDue = async (): Promise<void> => {
    const now = clock();
    const day = toDay(now);
    const sinceMidnight = now.getTime() - Date.parse(day);
    if (sinceMidnight < DUE_AFTER_MS) return;
    try {
      await checkDay(options, day);
    } catch (error) {
      if (sinceMidnight < MISSING_AFTER_MS || alarmedDay === day) {
        logger.warn({ err: error }, "the check of the books failed and is repeated");
        return;
      }
      alarmedDay = day;
      logger.error({ err: error, day }, "the check of the books is missing");
      reportError(new Error("The daily check of the books is missing", { cause: error }), day);
    }
  };

  const look = (): void => {
    // One after the other, also if a check takes longer than a minute.
    running = running.then(runIfDue);
  };

  return {
    runIfDue,
    start: () => {
      timer = setInterval(look, LOOK_EVERY_MS);
      look();
    },
    stop: async () => {
      clearInterval(timer);
      await running;
    },
  };
}

// [impl:wallet/fr-018#1]
async function checkDay(options: CheckOptions, day: string): Promise<void> {
  const { database, clock, logger } = options;
  const earlier = await database
    .selectFrom("platform.ledger_check")
    .select("day")
    .where("day", "=", sql<Date>`${day}::date`)
    .executeTakeFirst();
  if (earlier !== undefined) return;

  // Everything is read as of one instant, so a transaction that is committed meanwhile is no difference.
  const books = await database
    .transaction()
    .setIsolationLevel("repeatable read")
    .setAccessMode("read only")
    .execute(readBooks);

  const { checkedBalances, differences, circulation } = books;
  if (differences.length > 0) raiseAlarm(options, differences);
  await database
    .insertInto("platform.ledger_check")
    .values({
      day,
      finished_at: clock(),
      checked_balances: checkedBalances,
      difference_count: differences.length,
      differences: JSON.stringify(differences.slice(0, MAX_STORED)),
    })
    .onConflict((conflict) => conflict.column("day").doNothing())
    .execute();
  await database
    .deleteFrom("platform.ledger_check")
    .where("day", "<", sql<Date>`${day}::date - ${KEEP_DAYS}::integer`)
    .execute();
  logger.info(
    { day, checkedBalances, differenceCount: differences.length, circulation },
    "the books were checked",
  );
}

/** The log has all differences. The error tracking gets one report, because one defect often has many of them. */
function raiseAlarm(
  { logger, reportError }: CheckOptions,
  differences: readonly Difference[],
): void {
  const [first] = differences;
  if (first === undefined) return;
  for (const difference of differences.slice(0, MAX_STORED)) {
    logger.error(
      { ...difference, amount: difference.found - difference.expected },
      "a balance differs from its history",
    );
  }
  const { side, currency, expected, found, id } = first;
  // The identifier is a field of the report, because long ones are removed from its text.
  reportError(
    new Error(
      `${differences.length} balances differ from their history. The first is of the side ${side}, by ${found - expected} ${currency}`,
    ),
    id ?? side,
  );
}

async function readBooks(tx: Transaction): Promise<Books> {
  const { rows } = await sql<{
    side: string;
    id: string | null;
    currency: string;
    expected: string;
    found: string;
  }>`
    with history as (
      select side, coalesce(account_id, tournament_id) as id, currency, sum(amount) as total
      from platform.ledger_posting group by 1, 2, 3
    ), balance as (
      select 'player' as side, account_id as id, 'beads' as currency, beads as amount
        from platform.wallet
      union all select 'player', account_id, 'stitches', stitches from platform.wallet
      union all select 'escrow', tournament_id, 'beads', beads from platform.ledger_escrow
    )
    select side, id, currency, coalesce(total, 0) as expected, coalesce(amount, 0) as found
      from balance full join history using (side, id, currency)
      where side in ('player', 'escrow') and coalesce(total, 0) <> coalesce(amount, 0)
    union all
    select 'all', null, currency, 0, sum(total) from history group by currency having sum(total) <> 0
    order by side, id, currency`.execute(tx);
  const { rows: totals } = await sql<{ currency: string; checked: string; total: string }>`
    select 'beads' as currency, count(*) as checked, coalesce(sum(beads), 0) as total from (
      select beads from platform.wallet union all select beads from platform.ledger_escrow
    ) as beads
    union all
    select 'stitches', count(*), coalesce(sum(stitches), 0) from platform.wallet`.execute(tx);
  return {
    checkedBalances: totals.reduce((sum, { checked }) => sum + toNumber(checked), 0),
    differences: rows.map(({ side, id, currency, expected, found }) => ({
      side,
      id,
      currency,
      expected: toNumber(expected),
      found: toNumber(found),
    })),
    circulation: Object.fromEntries(
      totals.map(({ currency, total }) => [currency, toNumber(total)]),
    ),
  };
}

import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import { startOfNextDay, toDay } from "../../utc-day.ts";
import { limitReached } from "./refusals.ts";
import { DAILY_LIMIT } from "./rules.ts";

interface ExchangeDay {
  readonly day: string;
  /** The stitches that the player can still exchange on this day. */
  readonly remaining: number;
  readonly resetsAt: string;
}

/** Adds up what the player exchanged on the day of this instant. A decision needs the lock of the wallet. */
export async function readExchangeDay(
  tx: Transaction,
  accountId: string,
  now: Date,
): Promise<ExchangeDay> {
  const day = toDay(now);
  const { exchanged } = await tx
    .selectFrom("platform.currency_exchange")
    .select(sql<number>`coalesce(sum(stitches), 0)::integer`.as("exchanged"))
    .where("account_id", "=", accountId)
    .where("day", "=", sql<Date>`${day}::date`)
    .executeTakeFirstOrThrow();
  return { day, remaining: DAILY_LIMIT - exchanged, resetsAt: startOfNextDay(now) };
}

/** Refuses the whole amount if it is more than the rest of the day. */
// [impl:currency-exchange/fr-004#1]
export function requireRest(day: ExchangeDay, stitches: number): void {
  if (stitches > day.remaining) throw limitReached(day);
}

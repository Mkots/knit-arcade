import type { Transaction } from "@knit-arcade/database";

import { effectiveBooster } from "../daily-rewards/index.ts";
import { loyaltyMultiplier, seasonOf } from "../seasons/index.ts";
import { PLAIN_PERMILLE, takesBooster } from "./calculate.ts";
import type { Occasion } from "./causes.ts";

interface OccasionFactors {
  readonly seasonId: string;
  readonly multiplier: number;
  /** Otherwise the multiplier is the smallest one, and the season cannot be finalized before the transaction ends. */
  readonly isFinal: boolean;
  /** Only for causes that take it. */
  readonly booster: number;
}

/** The factors in force when the cause happened, however late this is asked. */
// [impl:loyalty/fr-004#1]
export async function readFactors(
  tx: Transaction,
  { accountId, decidedAt, causes }: Occasion,
): Promise<OccasionFactors> {
  const seasonId = seasonOf(decidedAt);
  const { permille, final } = await loyaltyMultiplier(tx, accountId, seasonId);
  const booster = causes.some(({ kind }) => takesBooster(kind))
    ? await effectiveBooster(tx, accountId, "loyalty", decidedAt)
    : PLAIN_PERMILLE;
  return { seasonId, multiplier: permille, isFinal: final, booster };
}

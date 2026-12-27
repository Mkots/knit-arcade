import type { Transaction } from "@knit-arcade/database";

import { seasonBefore } from "./calendar.ts";
import { BASE_MULTIPLIER, multiplierOfLevel } from "./multiplier-of-level.ts";

interface LoyaltyMultiplier {
  readonly permille: number;
  /** While it is not final, the season keeps a shared lock until the end of the transaction. */
  readonly final: boolean;
  /** The level that it follows from, or `null` without a result in the season before. */
  readonly level: number | null;
}

/** The multiplier of a player for a whole season. It follows from the result in the season directly before. */
// [impl:seasons/fr-012#1]
export async function loyaltyMultiplier(
  tx: Transaction,
  accountId: string,
  seasonId: string,
): Promise<LoyaltyMultiplier> {
  const before = seasonBefore(seasonId);
  const season = await tx
    .selectFrom("platform.season")
    .select("finalized_at")
    .where("id", "=", before)
    .executeTakeFirst();
  if (season === undefined) {
    // Nothing can follow from a season before the first one of the platform.
    return { permille: BASE_MULTIPLIER, final: await isFirst(tx, seasonId), level: null };
  }
  const isFinal = season.finalized_at !== null || (await waitForFinalization(tx, before));
  if (!isFinal) return { permille: BASE_MULTIPLIER, final: false, level: null };

  const result = await tx
    .selectFrom("platform.season_result")
    .select("level")
    .where("season_id", "=", before)
    .where("account_id", "=", accountId)
    .executeTakeFirst();
  if (result === undefined) return { permille: BASE_MULTIPLIER, final: true, level: null };
  return { permille: multiplierOfLevel(result.level), final: true, level: result.level };
}

/**
 * Tells whether the season is finalized once no finalization is under way. If it is not, the shared lock lets the finalization wait
 * for this transaction, so whoever corrects provisional grants afterwards finds all of them.
 */
// [impl:seasons/fr-013#1]
async function waitForFinalization(tx: Transaction, seasonId: string): Promise<boolean> {
  const season = await tx
    .selectFrom("platform.season")
    .select("finalized_at")
    .where("id", "=", seasonId)
    .forShare()
    .executeTakeFirstOrThrow();
  return season.finalized_at !== null;
}

async function isFirst(tx: Transaction, seasonId: string): Promise<boolean> {
  const earlier = await tx
    .selectFrom("platform.season")
    .select("id")
    .where("id", "<", seasonId)
    .limit(1)
    .executeTakeFirst();
  return earlier === undefined;
}

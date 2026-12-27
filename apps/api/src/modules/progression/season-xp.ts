import type { Transaction } from "@knit-arcade/database";

import { levelForXp } from "./levels.ts";

/** The XP of a player in a season, 0 without an award. */
export async function readSeasonXp(
  tx: Transaction,
  accountId: string,
  seasonId: string,
): Promise<number> {
  const progress = await tx
    .selectFrom("platform.season_progress")
    .select("xp")
    .where("account_id", "=", accountId)
    .where("season_id", "=", seasonId)
    .executeTakeFirst();
  return progress?.xp ?? 0;
}

/** The level of a player in a season, 1 without XP. */
export const levelOf = async (
  tx: Transaction,
  accountId: string,
  seasonId: string,
): Promise<number> => levelForXp(await readSeasonXp(tx, accountId, seasonId));

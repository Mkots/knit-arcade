import type { AccountParticipant } from "../identity/index.ts";
import { shareClosingLock } from "./closing-lock.ts";
import { multiplierOfLevel } from "./multiplier-of-level.ts";

/**
 * Exports and deletes the results of a player. It comes after the other modules, because it may wait for a closing. A closing never waits
 * for the lock of an account.
 */
// [impl:seasons/fr-020#1]
export const seasonsParticipant: AccountParticipant = {
  name: "seasons",
  async closeAccount(tx, accountId) {
    // A closing before this one has stored a result by now, and a later one finds no XP any more.
    await shareClosingLock(tx);
    await tx.deleteFrom("platform.season_result").where("account_id", "=", accountId).execute();
  },
  async exportAccount(tx, accountId) {
    const results = await tx
      .selectFrom("platform.season_result as result")
      .innerJoin("platform.season as season", "season.id", "result.season_id")
      .select(["season.id as season", "result.level", "result.xp", "result.place"])
      .where("result.account_id", "=", accountId)
      .where("season.finalized_at", "is not", null)
      .orderBy("season.id")
      .execute();
    return results.map(({ season, level, xp, place }) => ({
      season,
      level,
      xp,
      place,
      nextMultiplier: multiplierOfLevel(level),
    }));
  },
};

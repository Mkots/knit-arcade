import type { AccountParticipant } from "../identity/index.ts";

/** Exports and deletes the best scores of a player. Reports that arrive later find the account closed. */
// [impl:leaderboards/fr-017#1]
export const leaderboardsParticipant: AccountParticipant = {
  name: "leaderboards",
  async closeAccount(tx, accountId) {
    await tx.deleteFrom("platform.game_best_score").where("account_id", "=", accountId).execute();
  },
  async exportAccount(tx, accountId) {
    const scores = await tx
      .selectFrom("platform.game_best_score")
      .select(["season_id as season", "game_id as gameId", "score", "settled_at as settledAt"])
      .where("account_id", "=", accountId)
      .orderBy("season_id")
      .orderBy("game_id")
      .execute();
    return {
      bestScores: scores.map(({ season, gameId, score, settledAt }) => ({
        season,
        gameId,
        score,
        reachedAt: settledAt.toISOString(),
      })),
    };
  },
};

import { sql } from "kysely";

import type { AccountParticipant } from "../identity/index.ts";

/**
 * Exports what a player did in tournaments. After a deletion the rows stay, because they explain movements of value and the results of
 * others. They only have the identifier of the account, which then leads to nobody.
 */
// [impl:tournaments/fr-021#1]
export const tournamentsParticipant: AccountParticipant = {
  name: "tournaments",
  closeAccount: () => Promise.resolve(),
  async exportAccount(tx, accountId) {
    const entries = await tx
      .selectFrom("platform.tournament_entry as entry")
      .innerJoin("platform.tournament as tournament", "tournament.id", "entry.tournament_id")
      .leftJoin("platform.tournament_result as result", (join) =>
        join
          .onRef("result.tournament_id", "=", "entry.tournament_id")
          .onRef("result.account_id", "=", "entry.account_id"),
      )
      .select([
        "entry.tournament_id",
        sql<Record<string, string>>`tournament.definition -> 'name'`.as("name"),
        "tournament.state",
        "entry.paid_beads",
        "entry.entered_at",
        "result.place",
        "result.score",
        "result.prize_beads",
      ])
      .where("entry.account_id", "=", accountId)
      .orderBy("entry.entered_at")
      .orderBy("entry.id")
      .execute();
    const attempts = await tx
      .selectFrom("platform.tournament_attempt")
      .select(["tournament_id", "game_session_id", "game_id", "charged_at", "performance"])
      .where("account_id", "=", accountId)
      .orderBy("charged_at")
      .execute();
    return entries.map((entry) => ({
      tournamentId: entry.tournament_id,
      name: entry.name,
      paidBeads: entry.paid_beads,
      enteredAt: entry.entered_at.toISOString(),
      returned: entry.state === "cancelled",
      attempts: attempts
        .filter((attempt) => attempt.tournament_id === entry.tournament_id)
        .map((attempt) => ({
          gameSessionId: attempt.game_session_id,
          gameId: attempt.game_id,
          chargedAt: attempt.charged_at.toISOString(),
          performance: attempt.performance,
        })),
      place: entry.place,
      score: entry.score,
      prizeBeads: entry.prize_beads,
    }));
  },
};

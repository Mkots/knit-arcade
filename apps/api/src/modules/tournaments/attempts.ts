import type { TournamentEffect } from "@knit-arcade/contracts";
import { z } from "zod";

import type { SessionStartGuard, SettlementParticipant } from "../game-sessions/index.ts";
import { isWithin } from "./state.ts";
import { lockTournament } from "./tables.ts";

const windowSchema = z.object({ startsAt: z.date(), endsAt: z.date() });

/** Allows attempts to those with an entry, in the games and in the window of the tournament. It never charges anything. */
// [impl:tournaments/fr-006#1]
export const sessionStartGuard: SessionStartGuard = {
  async hold(tx, { accountId, tournamentId, gameId }) {
    // Before the lock, so that nobody without an entry can wait for a tournament.
    const entry = await tx
      .selectFrom("platform.tournament_entry")
      .select("id")
      .where("tournament_id", "=", tournamentId)
      .where("account_id", "=", accountId)
      .executeTakeFirst();
    if (entry === undefined) return { status: "refused", reason: "not_entered" };
    const tournament = await lockTournament(tx, tournamentId, "share");
    if (tournament?.state !== "open") return { status: "refused", reason: "not_running" };
    if (!tournament.document.gameIds.includes(gameId)) {
      return { status: "refused", reason: "game_not_included" };
    }
    const { startsAt, endsAt } = tournament;
    return { status: "held", held: { startsAt, endsAt } };
  },
  check: (held, chargedAt) => isWithin(windowSchema.parse(held), chargedAt),
};

/**
 * Counts a settled session for its tournament. Only settlements get here, so a refund never counts. The account is locked, so the
 * tournament cannot be cancelled meanwhile, and its closing waits for the session.
 */
// [impl:tournaments/fr-007#1]
export const settlementParticipant: SettlementParticipant = {
  name: "tournament",
  async settle(tx, { gameSessionId, tournamentId, accountId, gameId, chargedAt, performance }) {
    if (tournamentId === null) return null;
    const { state } = await tx
      .selectFrom("platform.tournament")
      .select("state")
      .where("id", "=", tournamentId)
      .executeTakeFirstOrThrow();
    if (state === "cancelled") return null;
    await tx
      .insertInto("platform.tournament_attempt")
      .values({
        game_session_id: gameSessionId,
        tournament_id: tournamentId,
        account_id: accountId,
        game_id: gameId,
        charged_at: chargedAt,
        performance,
      })
      .execute();
    return { tournamentId, performance } satisfies TournamentEffect;
  },
};

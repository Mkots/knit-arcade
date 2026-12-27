import { type DomainEvent, tournamentFinalizedSchema } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { EventConsumer } from "../outbox/index.ts";
import type { AwardResult, XpCause } from "./award-xp.ts";
import { XP_AMOUNTS } from "./xp-amounts.ts";

const readRanked = ({ payload }: DomainEvent) => tournamentFinalizedSchema.parse(payload).ranked;

/** Awards the XP of a finalized tournament, in one transaction for each player with a place. A cancelled one has no such event. */
// [impl:progression/fr-005#1]
export function createTournamentConsumer(
  award: (tx: Transaction, cause: XpCause) => Promise<AwardResult>,
): EventConsumer {
  return {
    name: "progression.tournament",
    events: ["tournament.finalized"],
    accountsOf: (event) => readRanked(event).map(({ accountId }) => accountId),
    handle: async (tx, event, accountId) => {
      const { tournamentId, ranked } = tournamentFinalizedSchema.parse(event.payload);
      const entry = ranked.find((each) => each.accountId === accountId);
      if (entry === undefined) throw new Error("A player without a place got a delivery");
      const cause = {
        accountId: entry.accountId,
        sourceId: tournamentId,
        occurredAt: event.occurredAt,
      };
      const baseXp = XP_AMOUNTS.tournamentParticipation;
      await award(tx, { ...cause, source: "tournament_participation", baseXp });
      const placeXp = XP_AMOUNTS.tournamentPlaces[entry.place - 1];
      if (placeXp === undefined) return;
      await award(tx, { ...cause, source: "tournament_place", baseXp: placeXp });
    },
  };
}

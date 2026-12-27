import type { Hono } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import type { AdminOperations } from "../administration/index.ts";
import type { SessionStartGuard, SettlementParticipant } from "../game-sessions/index.ts";
import { sessionStartGuard, settlementParticipant } from "./attempts.ts";
import { createCancelTournament } from "./cancel.ts";
import { type Closing, createClosing } from "./closing.ts";
import type { TournamentsOptions } from "./dependencies.ts";
import { createTournamentRoutes } from "./routes.ts";
import { createStandings } from "./standings.ts";

export { createTournamentKind } from "./accept-definition.ts";
export type { TournamentsOptions } from "./dependencies.ts";
export { tournamentsParticipant } from "./export.ts";
export { hasOpenTournaments, openTournaments, tournamentNames } from "./lookups.ts";

/** What sessions need to know about tournaments. They exist before the module, because it reads sessions itself. */
export const attempts: {
  readonly guard: SessionStartGuard;
  readonly participant: SettlementParticipant;
} = { guard: sessionStartGuard, participant: settlementParticipant };

export interface Tournaments extends Closing {
  readonly routes: Hono<ApiEnvironment>;
  readonly cancelTournament: AdminOperations["cancelTournament"];
}

/** Tournaments from their definition to their prizes. `start` begins to end those whose time is over. */
export function createTournaments(options: TournamentsOptions): Tournaments {
  return {
    ...createClosing(options),
    routes: createTournamentRoutes(options, createStandings(options)),
    cancelTournament: createCancelTournament(options),
  };
}

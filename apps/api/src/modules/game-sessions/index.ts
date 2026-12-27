import type { Hono } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import type { Dependencies } from "./dependencies.ts";
import { createReportRoutes } from "./report-routes.ts";
import { createSessionRoutes } from "./routes.ts";
import { createSweeper, type Sweeper } from "./sweeper.ts";

export { sessionsParticipant } from "./account-participant.ts";
export type { SessionStartGuard, SettledSession, SettlementParticipant } from "./participants.ts";
export {
  hasOpenSessions,
  sessionsForAdmin,
  settledSessionCount,
  settledSessions,
} from "./queries.ts";

export type GameSessionsOptions = Dependencies;

interface GameSessions extends Sweeper {
  /** For the browser of a player. */
  readonly routes: Hono<ApiEnvironment>;
  /** For the Game Server, on the internal listener only. */
  readonly reportRoutes: Hono<ApiEnvironment>;
}

/** Paid sessions from their charge to their one end. `start` begins the refunds because of time. */
export function createGameSessions(options: GameSessionsOptions): GameSessions {
  return {
    ...createSweeper(options),
    routes: createSessionRoutes(options),
    reportRoutes: createReportRoutes(options),
  };
}

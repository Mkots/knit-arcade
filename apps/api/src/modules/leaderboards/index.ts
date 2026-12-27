import type { Hono } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import type { EventConsumer } from "../outbox/index.ts";
import type { LeaderboardsOptions } from "./dependencies.ts";
import { createScoreFill, fillScores } from "./fill-scores.ts";
import { createScoreConsumer, finalConsumer } from "./game-scores.ts";
import { createProjector } from "./projector.ts";
import { createRankingRoutes } from "./routes.ts";

export { leaderboardsParticipant } from "./account-participant.ts";
export type { LeaderboardsOptions } from "./dependencies.ts";
export { seasonOrder, type Standing } from "./season-order.ts";

interface Leaderboards {
  readonly routes: Hono<ApiEnvironment>;
  readonly consumers: readonly EventConsumer[];
  /** One run of what `start` repeats, for tests. */
  readonly keepOnce: () => Promise<void>;
  /** Takes over the sessions from before the rankings existed, and rejects if that is interrupted. */
  readonly fillScores: () => Promise<void>;
  readonly start: () => void;
  readonly stop: () => Promise<void>;
}

/** The order of the players of a season and of a game. All of it follows from the data of other modules, and nothing is decided by it. */
export function createLeaderboards(options: LeaderboardsOptions): Leaderboards {
  const projector = createProjector(options);
  const fill = createScoreFill(options);
  return {
    routes: createRankingRoutes(options, projector),
    consumers: [projector.consumer, createScoreConsumer(options), finalConsumer],
    keepOnce: projector.run,
    fillScores: () => fillScores(options),
    // [impl:leaderboards/fr-004#1]
    start: () => {
      projector.start();
      fill.start();
    },
    stop: async () => {
      await Promise.all([projector.stop(), fill.stop()]);
    },
  };
}

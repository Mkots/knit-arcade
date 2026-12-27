import type { Hono } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import type { EventConsumer } from "../outbox/index.ts";
import { createAchievementConsumer } from "./consume-event.ts";
import type { AchievementsOptions } from "./dependencies.ts";
import { startRemoval } from "./remove-old-progress.ts";
import { createAchievementRoutes } from "./routes.ts";

export { achievementsParticipant } from "./account-participant.ts";
export { createAchievementKind } from "./definition.ts";
export type { AchievementsOptions } from "./dependencies.ts";
export { highestTiers } from "./list-achievements.ts";
export { removeOldProgress } from "./remove-old-progress.ts";

interface AchievementsModule {
  readonly routes: Hono<ApiEnvironment>;
  readonly consumers: readonly EventConsumer[];
  /** Starts to remove old progress. */
  readonly start: () => void;
  readonly stop: () => Promise<void>;
}

/** Goals that count by themselves while a player plays, and pay their rewards without a click. */
export function createAchievements(options: AchievementsOptions): AchievementsModule {
  let removal: ReturnType<typeof startRemoval> | undefined;
  return {
    routes: createAchievementRoutes(options),
    consumers: [createAchievementConsumer(options)],
    start: () => {
      removal ??= startRemoval(options);
    },
    stop: async () => removal?.stop(),
  };
}

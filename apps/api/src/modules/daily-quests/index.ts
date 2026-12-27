import type { Hono } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import type { EventConsumer } from "../outbox/index.ts";
import { createSessionConsumer } from "./consume-event.ts";
import type { DailyQuestsOptions } from "./dependencies.ts";
import { startRemoval } from "./remove-old-days.ts";
import { createQuestRoutes } from "./routes.ts";

export { questsParticipant } from "./account-participant.ts";
export type { DailyQuestsOptions } from "./dependencies.ts";
export { removeOldDays } from "./remove-old-days.ts";
export { createQuestTemplateKind } from "./template.ts";

interface DailyQuestsModule {
  readonly routes: Hono<ApiEnvironment>;
  readonly consumers: readonly EventConsumer[];
  /** Begins to remove old days. */
  readonly start: () => { readonly stop: () => Promise<void> };
}

/** Three quests a day for each player, which follow from how they played lately. */
export function createDailyQuests(options: DailyQuestsOptions): DailyQuestsModule {
  return {
    routes: createQuestRoutes(options),
    consumers: [createSessionConsumer(options)],
    start: () => startRemoval(options),
  };
}

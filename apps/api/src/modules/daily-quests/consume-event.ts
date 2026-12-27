import { toDay } from "../../utc-day.ts";
import type { EventConsumer } from "../outbox/index.ts";
import type { DailyQuestsOptions } from "./dependencies.ts";
import { advanceDay, ensureDay } from "./quest-day.ts";

/** Counts a settled session for the quests of the day of its charge, also if this day is over or nobody opened it. */
// [impl:daily-quests/fr-002#1]
export function createSessionConsumer(options: DailyQuestsOptions): EventConsumer {
  return {
    name: "daily-quests.session",
    events: ["game_session.settled"],
    handle: async (tx, { occurredAt }, accountId) => {
      if (accountId === null) throw new Error("A settled session belongs to a player");
      if ((await options.lockAccount(tx, accountId)) === "closed") return;
      const player = { accountId, day: toDay(occurredAt) };
      await ensureDay(tx, options, player);
      await advanceDay(tx, options, player);
    },
  };
}

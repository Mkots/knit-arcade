import { seasonFinalizedSchema } from "@knit-arcade/contracts";

import type { EventConsumer } from "../outbox/index.ts";

/** Notes that the grants of the season after a finalized one can be corrected, and wakes whoever does it. */
export function createSeasonConsumer(wake: () => void): EventConsumer {
  return {
    name: "loyalty.season",
    events: ["season.finalized"],
    handle: async (tx, { payload }) => {
      const { nextSeasonId, finalizedAt } = seasonFinalizedSchema.parse(payload);
      await tx
        .insertInto("platform.loyalty_correction_run")
        .values({ season_id: nextSeasonId, finalized_at: finalizedAt })
        .onConflict((conflict) => conflict.column("season_id").doNothing())
        .execute();
      return () => Promise.resolve(wake());
    },
  };
}

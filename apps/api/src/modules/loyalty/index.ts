import type { Hono } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import type { SettlementParticipant } from "../game-sessions/index.ts";
import type { EventConsumer } from "../outbox/index.ts";
import { type Correction, createCorrection } from "./correct.ts";
import type { LoyaltyOptions } from "./dependencies.ts";
import { createLoyaltyRoutes } from "./routes.ts";
import { createSeasonConsumer } from "./season-consumer.ts";
import { createSettlementParticipant } from "./settlement.ts";
import { createTournamentConsumer } from "./tournament-consumer.ts";

export { loyaltyParticipant } from "./account.ts";
export type { LoyaltyOptions } from "./dependencies.ts";

interface LoyaltyModule extends Pick<Correction, "start" | "stop"> {
  readonly routes: Hono<ApiEnvironment>;
  /** The first one of a settlement. */
  readonly settlementParticipant: SettlementParticipant;
  /** Takes part in what tournaments and seasons report. */
  readonly consumers: readonly EventConsumer[];
}

/** The stitches for spend, active days and tournament entries. `start` begins the corrections after a season. */
export function createLoyalty(options: LoyaltyOptions): LoyaltyModule {
  const { start, stop, wake } = createCorrection(options);
  return {
    start,
    stop,
    routes: createLoyaltyRoutes(options),
    settlementParticipant: createSettlementParticipant(options),
    consumers: [createTournamentConsumer(options), createSeasonConsumer(wake)],
  };
}

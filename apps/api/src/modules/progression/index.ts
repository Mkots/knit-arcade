import type { Transaction } from "@knit-arcade/database";
import type { Hono } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import type { SettlementParticipant } from "../game-sessions/index.ts";
import type { EventConsumer } from "../outbox/index.ts";
import { type AwardResult, awardXp, type XpCause } from "./award-xp.ts";
import type { ProgressionOptions } from "./dependencies.ts";
import { createProgressionRoutes } from "./routes.ts";
import { createSettlementParticipant } from "./settlement.ts";
import { createTournamentConsumer } from "./tournament-awards.ts";

export { progressionParticipant } from "./account-participant.ts";
export type { AwardedXp, AwardResult, XpCause } from "./award-xp.ts";
export { DEFAULT_TRACK } from "./default-track.ts";
export type { ProgressionOptions } from "./dependencies.ts";
export { createLevelTrackKind, levelTracks } from "./level-track.ts";
export { levelForXp, xpForLevel } from "./levels.ts";
export { levelOf, seasonStandings, seasonXp, seasonXpPlace } from "./season-xp.ts";
export { XP_AMOUNTS } from "./xp-amounts.ts";

interface ProgressionModule {
  readonly routes: Hono<ApiEnvironment>;
  /** Counts a cause of XP once, and grants the levels that it reaches. It locks the account and then the wallet. */
  readonly awardXp: (tx: Transaction, cause: XpCause) => Promise<AwardResult>;
  readonly settlementParticipant: SettlementParticipant;
  readonly consumers: readonly EventConsumer[];
}

/** The XP of a player in a season, and the levels that follow from it. */
export function createProgression(options: ProgressionOptions): ProgressionModule {
  const award: ProgressionModule["awardXp"] = (tx, cause) => awardXp(tx, options, cause);
  return {
    routes: createProgressionRoutes(options),
    awardXp: award,
    settlementParticipant: createSettlementParticipant(award),
    consumers: [createTournamentConsumer(award)],
  };
}

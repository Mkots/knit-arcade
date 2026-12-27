import type { Transaction } from "@knit-arcade/database";
import type { Hono } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import type { EventConsumer } from "../outbox/index.ts";
import type { PlayerProfileOptions } from "./dependencies.ts";
import { type PublicPlayer, readPublicPlayers } from "./public-players.ts";
import { createProfileRoutes } from "./routes.ts";
import { statisticsConsumer } from "./statistics.ts";
import { historyConsumer } from "./tournament-history.ts";

export { createProfileParticipant } from "./account-participant.ts";
export type { PlayerProfileOptions } from "./dependencies.ts";
export type { PublicPlayer } from "./public-players.ts";
export { rebuildStatistics } from "./statistics.ts";

interface PlayerProfile {
  readonly routes: Hono<ApiEnvironment>;
  /** Takes part in what sessions and tournaments report. */
  readonly consumers: readonly EventConsumer[];
  /** For every list that shows players to others. More than 100 identifiers are a defect of the caller. */
  readonly publicPlayers: (
    tx: Transaction,
    accountIds: readonly string[],
    locale: string,
  ) => Promise<ReadonlyMap<string, PublicPlayer>>;
}

/** The public side of a player: how they look, and what they reached. */
export function createPlayerProfile(options: PlayerProfileOptions): PlayerProfile {
  return {
    routes: createProfileRoutes(options),
    consumers: [statisticsConsumer, historyConsumer],
    publicPlayers: (tx, accountIds, locale) =>
      readPublicPlayers(tx, options, { accountIds, locale }),
  };
}

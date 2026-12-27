import type { Database } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { GameTitle } from "../game-catalog/index.ts";
import type { settledSessions } from "../game-sessions/index.ts";
import type { Identity } from "../identity/index.ts";
import type { createPlayerProfile } from "../player-profile/index.ts";
import type { RankingCommands } from "./ranking-store.ts";

/** What the module gets from the composition root. */
export interface LeaderboardsOptions {
  readonly database: Database;
  readonly valkey: RankingCommands;
  readonly clock: () => Date;
  readonly logger: Logger;
  readonly accounts: Pick<Identity["accounts"], "lockAccount" | "blockedAccounts">;
  readonly publicPlayers: ReturnType<typeof createPlayerProfile>["publicPlayers"];
  readonly gameTitles: (
    tx: Database,
    gameIds: readonly string[],
  ) => Promise<ReadonlyMap<string, Pick<GameTitle, "offered">>>;
  readonly settledSessions: typeof settledSessions;
}

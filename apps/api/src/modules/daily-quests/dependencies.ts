import type { Database, Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { BundleGrant, BundleResult } from "../daily-rewards/index.ts";
import type { GameTitle, PublishedGame } from "../game-catalog/index.ts";
import type { Identity } from "../identity/index.ts";
import type { AwardResult, XpCause } from "../progression/index.ts";

/** What the module gets from the composition root. */
export interface DailyQuestsOptions extends Pick<
  Identity["accounts"],
  "requireActiveAccount" | "lockAccount"
> {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
  readonly publishedGames: (tx: Database) => Promise<readonly PublishedGame[]>;
  readonly gameTitles: (
    tx: Database,
    gameIds: readonly string[],
  ) => Promise<ReadonlyMap<string, GameTitle>>;
  /** Both count a quest once, and lock the account and then the wallet. */
  readonly grantBundle: (tx: Transaction, grant: BundleGrant) => Promise<BundleResult>;
  readonly awardXp: (tx: Transaction, cause: XpCause) => Promise<AwardResult>;
}

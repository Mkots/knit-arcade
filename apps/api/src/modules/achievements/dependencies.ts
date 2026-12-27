import type { Database, Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { BundleGrant, BundleResult } from "../daily-rewards/index.ts";
import type { GameCatalog } from "../game-catalog/index.ts";
import type { Identity } from "../identity/index.ts";
import type { AwardResult, XpCause } from "../progression/index.ts";

/** What the module gets from the composition root. */
export interface AchievementsOptions
  extends Pick<Identity["accounts"], "lockAccount">, Pick<GameCatalog, "publishedGames"> {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
  /** The public address in front of the path of a picture. */
  readonly mediaUrl: string;
  /** Gives the reward of a tier, once for each key. The account is locked before. */
  readonly grantBundle: (tx: Transaction, grant: BundleGrant) => Promise<BundleResult>;
  readonly awardXp: (tx: Transaction, cause: XpCause) => Promise<AwardResult>;
}

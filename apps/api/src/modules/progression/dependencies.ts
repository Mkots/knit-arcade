import type { PublicItem } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { BundleGrant, BundleResult } from "../daily-rewards/index.ts";
import type { Identity } from "../identity/index.ts";
import type { Publish } from "../outbox/index.ts";
import type { AcceptedItem } from "../shop/index.ts";
import type { WalletFunctions } from "../wallet/index.ts";

/** What the module gets from the composition root. */
export interface ProgressionOptions
  extends Pick<Identity["accounts"], "lockAccount">, Pick<WalletFunctions, "lockWallets"> {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
  readonly reportError: (error: unknown, id: string) => void;
  readonly publish: Publish;
  /** Gives the reward of a level, once for each key. The account and the wallet are locked before. */
  readonly grantBundle: (tx: Transaction, grant: BundleGrant) => Promise<BundleResult>;
  /** An item as a browser gets it, in one language. */
  readonly presentItem: (item: AcceptedItem, locale: string) => PublicItem;
}

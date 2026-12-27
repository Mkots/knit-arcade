import type { Database, Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { Identity } from "../identity/index.ts";
import type { GrantOutcome, ItemGrant } from "../shop/index.ts";
import type { WalletFunctions } from "../wallet/index.ts";

/** What the module gets from the composition root. */
export interface DailyRewardsOptions
  extends
    Pick<WalletFunctions, "lockWallets" | "balances" | "post">,
    Pick<Identity["accounts"], "requireActiveAccount" | "lockAccount"> {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
  /** The public address in front of the path of a published picture. */
  readonly mediaUrl: string;
  /** Gives an item or its compensation. The account and the wallet are locked before. */
  readonly grantItem: (tx: Transaction, grant: ItemGrant) => Promise<GrantOutcome>;
}

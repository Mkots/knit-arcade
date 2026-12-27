import type { ItemRarity } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";

import type { WalletFunctions } from "../wallet/index.ts";

/** What the module gets from the composition root. */
export interface ExchangeOptions extends Pick<
  WalletFunctions,
  "lockWallets" | "balances" | "post"
> {
  readonly database: Database;
  readonly clock: () => Date;
  /** Locks the account until the end of the transaction, and refuses if it is blocked or deleted. */
  readonly requireActiveAccount: (tx: Transaction, accountId: string) => Promise<unknown>;
  /** Refuses with `part_closed` while an administrator has switched the exchange off. */
  readonly requirePartOpen: (tx: Transaction, part: "exchange") => Promise<void>;
  /** What the shop charges, in stitches. */
  readonly prices: Readonly<Record<ItemRarity, number>>;
}

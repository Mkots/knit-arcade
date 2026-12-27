import type { Database, Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { Identity } from "../identity/index.ts";
import type { WalletFunctions } from "../wallet/index.ts";

/** What the module gets from the composition root. */
export interface LoyaltyOptions
  extends Pick<WalletFunctions, "lockWallets" | "post">, Pick<Identity["accounts"], "lockAccount"> {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
  readonly reportError: (error: unknown, id: string) => void;
  /** The level of a player in a season. It may fail without a consequence for anything but the forecast. */
  readonly levelOf: (tx: Transaction, accountId: string, seasonId: string) => Promise<number>;
}

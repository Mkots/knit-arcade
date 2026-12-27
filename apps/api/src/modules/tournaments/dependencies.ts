import type { Database, Transaction } from "@knit-arcade/database";
import type { Valkey } from "iovalkey";
import type { Logger } from "pino";

import type { GameTitle } from "../game-catalog/index.ts";
import type { Identity } from "../identity/index.ts";
import type { Publish } from "../outbox/index.ts";
import type { PublicPlayer } from "../player-profile/index.ts";
import type { WalletFunctions } from "../wallet/index.ts";

/** What the module gets from the composition root. It reads other modules only through these functions. */
export interface TournamentsOptions {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
  readonly reportError: (error: unknown, id: string) => void;
  /** Keeps a copy of the standings for some seconds. Nothing is lost without it. */
  readonly valkey: Pick<Valkey, "get" | "set">;
  /** The public address in front of the path of a picture. */
  readonly mediaUrl: string;
  readonly accounts: Pick<
    Identity["accounts"],
    "requireActiveAccount" | "lockAccount" | "publicAccounts"
  >;
  readonly wallet: Pick<WalletFunctions, "post" | "balances" | "lockWallets">;
  readonly gameTitles: (
    tx: Database,
    gameIds: readonly string[],
  ) => Promise<ReadonlyMap<string, Pick<GameTitle, "title" | "offered">>>;
  readonly publicPlayers: (
    tx: Transaction,
    accountIds: readonly string[],
    locale: string,
  ) => Promise<ReadonlyMap<string, PublicPlayer>>;
  readonly sessions: {
    readonly settledSessionCount: (tx: Transaction, accountId: string) => Promise<number>;
    readonly hasOpenSessions: (
      tx: Transaction,
      search: { readonly tournamentId: string },
    ) => Promise<boolean>;
  };
  /** Refuses with `part_closed` while an administrator has switched the entries off. */
  readonly requirePartOpen: (tx: Transaction, part: "tournament_entries") => Promise<void>;
  readonly publish: Publish;
  /** Delivers what was published at once, instead of within a second. */
  readonly wake: () => void;
}

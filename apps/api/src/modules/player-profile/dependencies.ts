import type { ItemType, PublicItem } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { GameTitle } from "../game-catalog/index.ts";
import type { Identity } from "../identity/index.ts";
import type { AcceptedItem, ownedItems } from "../shop/index.ts";

type LocalizedText = Readonly<Record<string, string>>;

interface UnlockedAchievement {
  readonly title: LocalizedText;
  /** The highest one that the player unlocked. */
  readonly tier: "bronze" | "silver" | "gold";
}

/** What the module gets from the composition root. It reads other modules only through these functions. */
export interface PlayerProfileOptions {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
  readonly accounts: Pick<Identity["accounts"], "requireActiveAccount" | "publicAccounts">;
  readonly items: {
    /** What a player wears who has chosen nothing. */
    readonly defaults: Readonly<Record<ItemType, string>>;
    readonly byId: (
      tx: Database,
      itemIds: readonly string[],
    ) => Promise<ReadonlyMap<string, AcceptedItem>>;
    readonly owned: typeof ownedItems;
    readonly owns: (tx: Database, accountId: string, itemId: string) => Promise<boolean>;
    readonly present: (item: AcceptedItem, locale: string) => PublicItem;
  };
  readonly gameTitles: (
    tx: Database,
    gameIds: readonly string[],
  ) => Promise<ReadonlyMap<string, Pick<GameTitle, "title" | "offered">>>;
  /** Without a name, the season is called after its month. */
  readonly runningSeason: (
    tx: Transaction,
    instant: Date,
  ) => Promise<{ readonly id: string; readonly name: LocalizedText | null }>;
  /** 1 without any XP in this season. */
  readonly levelOf: (tx: Transaction, accountId: string, seasonId: string) => Promise<number>;
  readonly highestTiers: (
    tx: Transaction,
    accountId: string,
  ) => Promise<readonly UnlockedAchievement[]>;
}

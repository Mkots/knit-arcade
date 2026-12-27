import type { Transaction } from "@knit-arcade/database";
import type { Hono } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import type { ShopOptions } from "./dependencies.ts";
import { grantItem, type GrantOutcome, type ItemGrant } from "./grant.ts";
import { createShopRoutes } from "./routes.ts";

export { shopParticipant } from "./account-participant.ts";
export { createItemKind } from "./definition.ts";
export type { ShopOptions } from "./dependencies.ts";
export type { GrantOutcome, ItemGrant } from "./grant.ts";
export { ownedItems, ownsItem } from "./inventory.ts";
export { type AcceptedItem, itemsById, presentItem } from "./items.ts";
export { DEFAULT_ITEMS } from "./platform-items.ts";
export { ITEM_COMPENSATION, ITEM_PRICES } from "./prices.ts";

interface ShopModule {
  readonly routes: Hono<ApiEnvironment>;
  /** Gives an item or its compensation, once for each source. The caller has locked the account and then the wallet. */
  readonly grantItem: (tx: Transaction, grant: ItemGrant) => Promise<GrantOutcome>;
}

/** Cosmetic items: who may buy them, who owns them, and what other modules may give. */
export function createShop(options: ShopOptions): ShopModule {
  return {
    routes: createShopRoutes(options),
    grantItem: (tx, grant) => grantItem(tx, options, grant),
  };
}

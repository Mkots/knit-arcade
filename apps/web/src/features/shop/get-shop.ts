import {
  type Inventory,
  inventorySchema,
  type Purchase,
  type Shop,
  shopSchema,
} from "@knit-arcade/contracts";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { createIsomorphicFn } from "@tanstack/react-start";

import { loadInTime } from "../app-shell/section.tsx";
import { askPlatform } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import { readCollectionOnServer, readShopOnServer } from "./read-shop.server.ts";

const SHOP = "shop";

/** All items for sale. The page filters them, so that a filter needs no request. */
export const shopQuery = (language: Language) =>
  queryOptions({
    queryKey: [SHOP, "items", language],
    queryFn: ({ signal }) =>
      loadInTime(
        (limited) =>
          askPlatform(`/shop?locale=${language}`, { schema: shopSchema, signal: limited }),
        signal,
      ),
    retry: false,
  });

export const collectionQuery = (language: Language) =>
  queryOptions({
    queryKey: [SHOP, "collection", language],
    queryFn: ({ signal }) =>
      loadInTime(
        (limited) =>
          askPlatform(`/inventory?locale=${language}`, {
            schema: inventorySchema,
            signal: limited,
          }),
        signal,
      ),
    retry: false,
  });

/** For the loader of the page. In the browser, the parts of the page ask themselves. */
export const loadShop = createIsomorphicFn()
  .server((language: Language) => readShopOnServer(language))
  .client((_language: Language): Promise<Shop | undefined> => Promise.resolve(undefined));

export const loadCollection = createIsomorphicFn()
  .server((language: Language) => readCollectionOnServer(language))
  .client((_language: Language): Promise<Inventory | undefined> => Promise.resolve(undefined));

/** Shows a purchase at once. What follows from it for other items comes with the next answer of the platform. */
export function showPurchase(
  client: QueryClient,
  language: Language,
  { itemId, stitches }: Purchase,
): void {
  client.setQueryData(
    shopQuery(language).queryKey,
    (shop) =>
      shop && {
        ...shop,
        stitches,
        items: shop.items.map((item) =>
          item.id === itemId ? { ...item, owned: true, missing: 0 } : item,
        ),
      },
  );
}

/** Reads the items and the collection again. */
export async function refreshShop(client: QueryClient): Promise<void> {
  await client.invalidateQueries({ queryKey: [SHOP] });
}

import {
  type Inventory,
  itemTypeSchema,
  type Offer,
  type PublicItem,
  purchaseRequestSchema,
  type Shop,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { type Context, Hono } from "hono";
import { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import { Refusal } from "../../refusal.ts";
import { readIdempotencyKey, requirePlayer } from "../../requests.ts";
import type { ShopOptions } from "./dependencies.ts";
import { ownedItems } from "./inventory.ts";
import { findItemsForSale, presentItem } from "./items.ts";
import { ITEM_PRICES } from "./prices.ts";
import { buyItem } from "./purchase.ts";

const localeSchema = z.string().catch("en");

/** What a browser may ask about the shop and the collection of its player. */
export function createShopRoutes(options: ShopOptions): Hono<ApiEnvironment> {
  const { database, clock, logger, requireActiveAccount } = options;
  const routes = new Hono<ApiEnvironment>();

  routes.get("/shop", async (context) => {
    const type = itemTypeSchema.optional().safeParse(context.req.query("type"));
    if (!type.success) throw new Refusal(400, "invalid_request", "The type is not valid");
    const accountId = context.get("player")?.accountId;
    const locale = readLocale(context);
    const shop = await database.transaction().execute(async (tx): Promise<Shop> => {
      const items = await findItemsForSale(tx, { now: clock(), type: type.data });
      const player = accountId === undefined ? undefined : await readPlayer(tx, options, accountId);
      return {
        open: await isOpen(tx, options),
        stitches: player?.stitches ?? null,
        items: items.map((item) => createOffer(presentItem(item, options, locale), item, player)),
      };
    });
    return context.json(shop);
  });

  routes.post("/shop/:itemId/purchase", async (context) => {
    const itemId = z.uuid().safeParse(context.req.param("itemId"));
    const operationId = readIdempotencyKey(context);
    const body = purchaseRequestSchema.safeParse(await context.req.json().catch(() => undefined));
    if (!itemId.success || !body.success) {
      throw new Refusal(400, "invalid_request", "The item or the price is not valid");
    }
    const { accountId } = requirePlayer(context);
    const order = {
      accountId,
      itemId: itemId.data.toLowerCase(),
      operationId,
      price: body.data.price,
    };
    const { replayed, ...purchase } = await database
      .transaction()
      .execute((tx) => buyItem(tx, options, order));
    if (replayed) {
      context.header("idempotent-replay", "true");
      return context.json(purchase);
    }
    logger.info({ item: purchase.itemId, price: purchase.price }, "item purchased");
    return context.json(purchase, 201);
  });

  routes.get("/inventory", async (context) => {
    const { accountId } = requirePlayer(context);
    const locale = readLocale(context);
    const owned = await database.transaction().execute(async (tx) => {
      await requireActiveAccount(tx, accountId);
      return ownedItems(tx, accountId);
    });
    const items = owned.map(({ item, acquiredAt, source }) =>
      Object.assign(presentItem(item, options, locale), {
        acquiredAt: acquiredAt?.toISOString() ?? null,
        source,
      }),
    );
    return context.json({ items } satisfies Inventory);
  });

  return routes;
}

const readLocale = (context: Context<ApiEnvironment>): string =>
  localeSchema.parse(context.req.query("locale"));

type ShopVisitor = Awaited<ReturnType<typeof readPlayer>>;

/** An item with its price, and for a player what it means for them. */
function createOffer(
  item: PublicItem,
  { saleEndsAt }: { readonly saleEndsAt: Date | null },
  player: ShopVisitor | undefined,
): Offer {
  const price = ITEM_PRICES[item.rarity];
  const offer = { ...item, price, saleEndsAt: saleEndsAt?.toISOString() ?? null };
  if (player === undefined) return offer;
  const owned = player.owned.has(item.id);
  return { ...offer, owned, missing: owned ? 0 : Math.max(0, price - player.stitches) };
}

async function readPlayer(tx: Transaction, { balances }: ShopOptions, accountId: string) {
  const { stitches } = await balances(tx, accountId);
  const owned = await ownedItems(tx, accountId);
  return { stitches, owned: new Set(owned.map(({ item }) => item.id)) };
}

/** For the page, a closed shop is no failure. */
async function isOpen(tx: Transaction, { requirePartOpen }: ShopOptions): Promise<boolean> {
  try {
    await requirePartOpen(tx, "shop");
    return true;
  } catch (error) {
    if (error instanceof Refusal && error.code === "part_closed") return false;
    throw error;
  }
}

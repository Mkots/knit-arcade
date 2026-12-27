import { randomUUID } from "node:crypto";

import {
  applyShippedDefinitions,
  publishDefinition,
  requirePartOpen,
} from "@knit-arcade/api/administration";
import { createInternalApp } from "@knit-arcade/api/internal-server";
import {
  createItemKind,
  createShop,
  type GrantOutcome,
  itemsById,
  type ShopOptions,
} from "@knit-arcade/api/shop";
import {
  type ArcadePart,
  errorEnvelopeSchema,
  inventorySchema,
  type ItemDocument,
  itemDocumentSchema,
  purchaseSchema,
  shopSchema,
} from "@knit-arcade/contracts";

import { createProofs, noOperations } from "./platform-stand-ins.ts";
import {
  describeStitches,
  type Neighbours,
  startWallet,
  type WalletSettings,
} from "./wallet/fixture.ts";

export const WEB_ORIGIN = "https://knit-arcade.example";
export const MEDIA_URL = "https://assets.example/media";

/** The identifier of an item that comes with the platform, by its number in the specification. */
export const shippedId = (number: number): string =>
  `00000000-0000-7000-8015-${String(number).padStart(12, "0")}`;

/** An avatar that is for sale since the first day of the year, with the changes that a test needs. */
export function describeItem(change: Partial<ItemDocument> = {}): ItemDocument {
  return {
    type: "avatar",
    rarity: "common",
    origin: "shop",
    name: { en: "Pocket Otter" },
    description: { en: "Keeps a spare button." },
    picture: {
      path: "public/cms/pocket-otter.webp",
      width: 512,
      height: 512,
      type: "image/webp",
      bytes: 48_213,
      alt: { en: "A knitted otter with a pocket" },
    },
    saleStartsAt: "2027-01-01T00:00:00.000Z",
    saleEndsAt: null,
    ...change,
  };
}

interface Order {
  readonly key?: string;
  readonly price?: number;
}

/** What came out of a purchase: its answer, or the code of the refusal with its details. */
export interface PurchaseAnswer {
  readonly status: number;
  readonly isRepetition: boolean;
  readonly purchase?: {
    readonly itemId: string;
    readonly price: number;
    readonly stitches: number;
  };
  readonly code?: string;
  readonly details?: unknown;
}

const createOptions = ({ wallet, accounts, ...common }: Neighbours): ShopOptions => ({
  ...common,
  mediaUrl: MEDIA_URL,
  webOrigin: WEB_ORIGIN,
  requireActiveAccount: (tx, accountId) => accounts.requireActiveAccount(tx, accountId),
  requirePartOpen,
  lockWallets: wallet.lockWallets,
  balances: wallet.balances,
  post: wallet.post,
});

/** The shop with the real wallet, a clock that only the test moves, and the items that come with the platform. */
export async function startShop({ addRoutes }: Pick<WalletSettings, "addRoutes"> = {}) {
  const platform = await startWallet({
    names: {
      item: async (tx, ids) =>
        new Map(Array.from(await itemsById(tx, ids), ([id, { name }]) => [id, name])),
    },
    addRoutes: (neighbours) => {
      const { routes } = createShop(createOptions(neighbours));
      if (addRoutes !== undefined) routes.route("/", addRoutes(neighbours));
      return routes;
    },
  });
  const { database, clock, logger, run, request } = platform;
  const shop = createShop(createOptions(platform));
  const kind = createItemKind({ clock, logger });
  await applyShippedDefinitions({ database, clock, logger }, [kind]);

  const proofs = createProofs(clock);
  const administration = createInternalApp({
    database,
    logger,
    clock,
    kinds: [],
    operations: noOperations,
    proofKeys: proofs.keys,
    reportError: () => {},
  });

  const publish = (id: string, version: number, document: ItemDocument | null) =>
    publishDefinition({ database, clock }, { kind, id, version, document, actor: null });

  return {
    ...platform,
    shop,
    kind,
    /** Switches purchases or another part on or off, as an administrator does. */
    switchTo: async (state: "open" | "closed", part: ArcadePart = "shop"): Promise<void> => {
      const [method, path, key] = ["POST", `/internal/v1/admin/switches/${part}`, randomUUID()];
      const reason = "Wrong price shown since 09:00";
      const body = JSON.stringify({ open: state === "open", reason });
      const { ok } = await administration.request(path, {
        method,
        headers: {
          authorization: `Bearer ${proofs.sign({ method, path, key, body })}`,
          "idempotency-key": key,
        },
        body,
      });
      if (!ok) throw new Error("The switch did not change");
    },
    publish,
    /** Publishes a new item and returns its identifier. */
    addItem: async (change?: Partial<ItemDocument>): Promise<string> => {
      const id = randomUUID();
      const result = await publish(id, 1, itemDocumentSchema.parse(describeItem(change)));
      if (result.status !== "accepted") throw new Error(JSON.stringify(result));
      return id;
    },
    createPlayerWithStitches: async (stitches: number): Promise<string> => {
      const player = await platform.createPlayer();
      await platform.post(describeStitches(player, stitches));
      return player;
    },
    buy: async (
      player: string | undefined,
      itemId: string,
      { key = randomUUID(), price = 1500 }: Order = {},
    ): Promise<PurchaseAnswer> => {
      const { status, headers, body } = await request("POST", `/v1/shop/${itemId}/purchase`, {
        key,
        body: { price },
        ...(player !== undefined && { player }),
      });
      const isRepetition = headers.get("idempotent-replay") === "true";
      if (status < 300) {
        return { status, isRepetition, purchase: purchaseSchema.strict().parse(body) };
      }
      const { code, details } = errorEnvelopeSchema.parse(body).error;
      return { status, isRepetition, code, ...(details !== undefined && { details }) };
    },
    /** Grants an item as the rewards of levels do: with the locks of the account and the wallet. */
    grant: (accountId: string, itemId: string, sourceKey: string): Promise<GrantOutcome> =>
      run(async (tx) => {
        await platform.accounts.requireActiveAccount(tx, accountId);
        await platform.wallet.lockWallets(tx, [accountId]);
        return shop.grantItem(tx, { accountId, itemId, source: "level", sourceKey });
      }),
    readShop: async (player?: string, query = "") => {
      const { body } = await request("GET", `/v1/shop${query}`, {
        ...(player !== undefined && { player }),
      });
      return shopSchema.parse(body);
    },
    readCollection: async (player: string, query = "") => {
      const { body } = await request("GET", `/v1/inventory${query}`, { player });
      return inventorySchema.strict().parse(body).items;
    },
    /** The rows of a player, without the starter set, the oldest first. */
    readOwned: (accountId: string) =>
      database
        .selectFrom("platform.owned_item")
        .select(["item_id as itemId", "source", "price_stitches as price"])
        .where("account_id", "=", accountId)
        .orderBy("acquired_at")
        .orderBy("item_id")
        .execute(),
  };
}

export type TestShop = Awaited<ReturnType<typeof startShop>>;

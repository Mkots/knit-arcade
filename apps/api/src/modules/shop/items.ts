import {
  itemOriginSchema,
  itemRaritySchema,
  itemTypeSchema,
  type ItemDocument,
  type ItemType,
  type PublicItem,
} from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";
import { sql } from "kysely";
import { z } from "zod";

const FALLBACK_LOCALE = "en";

const localizedSchema = z.record(z.string(), z.string());
const rowSchema = z.object({
  id: z.string(),
  type: itemTypeSchema,
  rarity: itemRaritySchema,
  origin: itemOriginSchema,
  name: localizedSchema,
  description: localizedSchema,
  picture: z.object({
    path: z.string(),
    width: z.int(),
    height: z.int(),
    alt: localizedSchema,
  }),
});

/** An item in the form that was accepted last, whether it is for sale or not. */
export type AcceptedItem = z.infer<typeof rowSchema>;

interface ItemForSale extends AcceptedItem {
  readonly saleEndsAt: Date | null;
}

export const ITEM_COLUMNS = [
  "item.id",
  "item.type",
  "item.rarity",
  "item.origin",
  "item.name",
  "item.description",
  "item.picture",
] as const;

/** Every row was checked before it was stored. */
export const readItem = (row: unknown): AcceptedItem => rowSchema.parse(row);

interface SaleSearch {
  readonly now: Date;
  readonly type?: ItemType | undefined;
  readonly itemId?: string;
}

/** The items for sale at an instant, those whose sale started last first. The start is included, and the end is not. */
// [impl:shop/fr-003#1]
export async function findItemsForSale(
  tx: Database,
  { now, type, itemId }: SaleSearch,
): Promise<ItemForSale[]> {
  const rows = await tx
    .selectFrom("platform.item as item")
    .select([...ITEM_COLUMNS, "item.sale_ends_at"])
    .where("item.origin", "=", "shop")
    .where("item.state", "=", "published")
    .where("item.sale_starts_at", "<=", now)
    .where((query) =>
      query.or([query("item.sale_ends_at", "is", null), query("item.sale_ends_at", ">", now)]),
    )
    .$if(type !== undefined, (query) => query.where("item.type", "=", type ?? ""))
    .$if(itemId !== undefined, (query) => query.where("item.id", "=", itemId ?? ""))
    .orderBy("item.sale_starts_at", "desc")
    .orderBy(sql`item.name ->> ${FALLBACK_LOCALE}`)
    .orderBy("item.id")
    .execute();
  return rows.map((row) => Object.assign(readItem(row), { saleEndsAt: row.sale_ends_at }));
}

/** Accepted items by their identifiers, also those that were withdrawn. Unknown ones are missing. */
export async function itemsById(
  tx: Database,
  itemIds: readonly string[],
): Promise<ReadonlyMap<string, AcceptedItem>> {
  if (itemIds.length === 0) return new Map();
  const rows = await tx
    .selectFrom("platform.item as item")
    .select(ITEM_COLUMNS)
    .where("item.id", "in", itemIds)
    .execute();
  return new Map(rows.map((row) => [row.id, readItem(row)]));
}

/** Where browsers find the pictures. */
export interface PictureAddresses {
  /** The public address in front of the path of a published picture. */
  readonly mediaUrl: string;
  /** The web application has the pictures that came with the platform. */
  readonly webOrigin: string;
}

/** An item as a browser gets it, in one language. */
export function presentItem(
  { id, type, rarity, name, description, picture }: AcceptedItem,
  { mediaUrl, webOrigin }: PictureAddresses,
  locale: string,
): PublicItem {
  const { path, width, height, alt } = picture;
  const base = isShippedPath(path) ? webOrigin : mediaUrl;
  return {
    id,
    type,
    rarity,
    name: choose(name, locale),
    description: choose(description, locale),
    picture: { url: new URL(path, `${base}/`).href, width, height, alt: choose(alt, locale) },
  };
}

/** Whether a picture came with the platform, and not from the content management. */
export function isShippedPath(path: ItemDocument["picture"]["path"]): boolean {
  return path.startsWith("items/");
}

/** The language comes from a request, and may be anything. */
function choose(text: Readonly<Record<string, string>>, locale: string): string {
  return (Object.hasOwn(text, locale) ? text[locale] : text[FALLBACK_LOCALE]) ?? "";
}

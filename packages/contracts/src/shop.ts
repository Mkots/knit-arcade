import { z } from "zod";

import { publicPictureSchema } from "./game-catalog.ts";
import { localizedText, optionalField, pictureSchema } from "./publications.ts";

const instantSchema = z.iso.datetime({ precision: 3 });

export const itemTypeSchema = z.enum(["avatar", "frame", "background"]);
export const itemRaritySchema = z.enum(["common", "rare", "epic"]);
export const itemOriginSchema = z.enum(["shop", "level", "starter"]);

const uploadedPicture = pictureSchema({ maxAlt: 200 });

/** What an administrator publishes about an item. There is no field for a price, because the rarity decides it. */
// [impl:shop/fr-001#1]
export const itemDocumentSchema = z.strictObject({
  type: itemTypeSchema,
  rarity: itemRaritySchema,
  origin: itemOriginSchema,
  name: localizedText({ max: 40 }),
  description: localizedText({ max: 200 }),
  picture: uploadedPicture.extend({
    // The second one came with the platform, which checks that it belongs to the item.
    path: z.union([uploadedPicture.shape.path, z.string().regex(/^items\/[\w-]+\.webp$/)]),
    alt: localizedText({ max: 200 }),
  }),
  saleStartsAt: optionalField(instantSchema),
  saleEndsAt: optionalField(instantSchema),
});

const publicItemSchema = z.object({
  id: z.uuid(),
  type: itemTypeSchema,
  rarity: itemRaritySchema,
  name: z.string(),
  description: z.string(),
  picture: publicPictureSchema,
});

const offerSchema = publicItemSchema.extend({
  /** In stitches. */
  price: z.int().positive(),
  saleEndsAt: instantSchema.nullable(),
  /** Only for a player. */
  owned: z.boolean().optional(),
  /** The stitches that the balance of the player lacks. */
  missing: z.int().nonnegative().optional(),
});

/** The answer of `GET /v1/shop`, in the order in which the items are shown. */
export const shopSchema = z.object({
  /** False while purchases are switched off. */
  open: z.boolean(),
  /** The balance of the player, or null for a guest. */
  stitches: z.int().nonnegative().nullable(),
  items: z.array(offerSchema),
});

/** The price that the player saw. */
export const purchaseRequestSchema = z.object({ price: z.int().positive() });

export const purchaseSchema = z.object({
  itemId: z.uuid(),
  price: z.int().positive(),
  /** The balance right after the purchase. */
  stitches: z.int().nonnegative(),
});

/** `details` of `price_changed`. */
export const priceChangedDetailsSchema = z.object({ price: z.int().positive() });
/** `details` of `insufficient_balance` for a purchase. */
export const missingStitchesDetailsSchema = z.object({ missing: z.int().positive() });

const collectedItemSchema = publicItemSchema.extend({
  /** Null for the starter set. */
  acquiredAt: instantSchema.nullable(),
  source: z.enum(["purchase", "level", "starter"]),
});

/** The answer of `GET /v1/inventory`. */
export const inventorySchema = z.object({ items: z.array(collectedItemSchema) });

export type ItemType = z.infer<typeof itemTypeSchema>;
export type ItemRarity = z.infer<typeof itemRaritySchema>;
export type ItemOrigin = z.infer<typeof itemOriginSchema>;
export type ItemDocument = z.infer<typeof itemDocumentSchema>;
export type PublicItem = z.infer<typeof publicItemSchema>;
export type Offer = z.infer<typeof offerSchema>;
export type Shop = z.infer<typeof shopSchema>;
export type Purchase = z.infer<typeof purchaseSchema>;
export type CollectedItem = z.infer<typeof collectedItemSchema>;
export type Inventory = z.infer<typeof inventorySchema>;

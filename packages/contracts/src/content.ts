import { z } from "zod";

import { publicPictureSchema } from "./game-catalog.ts";
import { localizedText, optionalField, pictureSchema } from "./publications.ts";

const MAX_ALT = 125;
export const MAX_LEVEL = 60;
export const MAX_BANNERS = 5;
export const MAX_PROMOTIONS = 4;
/** At most this many pages can be published. */
export const MAX_PAGES = 500;

/** The pages of the platform that a banner can lead to. */
export const PLACES = [
  "games",
  "tournaments",
  "rewards",
  "shop",
  "rankings",
  "profile",
  "register",
] as const;

const gameTargetSchema = z.strictObject({ kind: z.literal("game"), id: z.string().max(40) });
const uuid = z.uuid().transform((id) => id.toLowerCase());

export const targetSchema = z.discriminatedUnion("kind", [
  gameTargetSchema,
  z.strictObject({ kind: z.literal("tournament"), id: uuid }),
  z.strictObject({ kind: z.literal("page"), id: uuid }),
  z.strictObject({ kind: z.literal("place"), id: z.enum(PLACES) }),
]);

const contentPicture = pictureSchema({ maxAlt: MAX_ALT });
const levelSchema = z.int().min(1).max(MAX_LEVEL);

/** Who sees an announcement, and when. */
const conditions = {
  target: targetSchema,
  audience: z.enum(["guests", "players", "everybody"]),
  levels: optionalField(z.strictObject({ from: levelSchema, to: levelSchema })),
  startsAt: optionalField(z.iso.datetime()),
  endsAt: optionalField(z.iso.datetime()),
  priority: z.int().min(0).max(100),
};

/** The form of the documents. The module `content` of the Platform API has the rules about their values. */
export const bannerDocumentSchema = z.strictObject({
  title: localizedText({ max: 60 }),
  text: localizedText({ max: 140 }),
  button: localizedText({ max: 24 }),
  pictures: z.strictObject({ phone: contentPicture, desktop: contentPicture }),
  ...conditions,
});

export const promotionDocumentSchema = z.strictObject({
  title: localizedText({ max: 40 }),
  text: localizedText({ max: 80 }),
  picture: contentPicture,
  ...conditions,
});

/** A code of its own, because the reason has to name what a text cannot contain. */
const notAllowed = (path: string[], error: string) => ({
  path,
  error,
  params: { code: "content_not_allowed" },
});

const addressSchema = z.url({ protocol: /^https$/ });
/** The form counts as well, because a browser would repair an address such as `https:example.com`. */
const ENCRYPTED_WITHOUT_USER = /^https:\/\/[^/\\\s@?#]+(?:[/?#][^\\\s]*)?$/i;

/** A link to another site. Nothing but an encrypted address without a user is one. */
const isOutsideAddress = (address: string): boolean =>
  ENCRYPTED_WITHOUT_USER.test(address) && addressSchema.safeParse(address).success;

const pieceSchema = z
  .strictObject({
    text: z.string().min(1),
    bold: z.boolean().optional(),
    italic: z.boolean().optional(),
    target: targetSchema.optional(),
    href: z.string().optional(),
  })
  .refine(
    ({ href }) => href === undefined || isOutsideAddress(href),
    notAllowed(["href"], "Must be an address that starts with https://"),
  )
  .refine(
    ({ href, target }) => href === undefined || target === undefined,
    notAllowed(["href"], "A link has only one target"),
  );
const contentSchema = z.array(pieceSchema).min(1).max(200);

const knownBlockSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("heading"),
    level: z.union([z.literal(2), z.literal(3)]),
    content: contentSchema,
  }),
  z.strictObject({ kind: z.literal("paragraph"), content: contentSchema }),
  z.strictObject({
    kind: z.literal("list"),
    ordered: z.boolean(),
    items: z.array(contentSchema).min(1).max(100),
  }),
  z.strictObject({ kind: z.literal("picture"), picture: contentPicture }),
]);
type Block = z.infer<typeof knownBlockSchema>;

const BLOCK_KINDS: readonly unknown[] = [
  "heading",
  "paragraph",
  "list",
  "picture",
] satisfies Block["kind"][];
const blockSchema = z
  .looseObject({ kind: z.unknown() })
  .refine(
    ({ kind }) => BLOCK_KINDS.includes(kind),
    notAllowed(["kind"], "A page has headings, paragraphs, lists and pictures"),
  )
  .pipe(knownBlockSchema);

const MAX_CHARACTERS = 50_000;

const count = (content: z.infer<typeof contentSchema>): number =>
  content.reduce((sum, { text }) => sum + text.length, 0);

function countCharacters(block: Block): number {
  if (block.kind === "picture") return 0;
  if (block.kind === "list") return block.items.reduce((sum, item) => sum + count(item), 0);
  return count(block.content);
}

/** The text of a page in one language. It is never HTML, so there is nothing to clean. */
// [impl:lobby-content/fr-016#1]
const blocksSchema = z
  .array(blockSchema)
  .min(1)
  .max(200)
  .refine(
    (blocks) => blocks.reduce((sum, block) => sum + countCharacters(block), 0) <= MAX_CHARACTERS,
    { error: `Has more than ${MAX_CHARACTERS} characters`, params: { code: "too_long" } },
  );

export const pageDocumentSchema = z.strictObject({
  slug: z
    .string()
    .min(1)
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Must have lower-case letters, digits and hyphens"),
  title: localizedText({ max: 60 }),
  description: localizedText({ max: 160 }),
  blocks: z.strictObject({ en: blocksSchema }),
});

/** A place inside of the platform, as a path of the web application. */
const pathSchema = z.string().regex(/^\/(?![/\\])/);

const announcement = {
  id: z.uuid(),
  title: z.string(),
  text: z.string(),
  target: z.object({ kind: z.enum(["game", "tournament", "page", "place"]), path: pathSchema }),
};
const bannerSchema = z.object({
  ...announcement,
  button: z.string(),
  pictures: z.object({ phone: publicPictureSchema, desktop: publicPictureSchema }),
});
const promotionSchema = z.object({ ...announcement, picture: publicPictureSchema });

/** The answer of `GET /v1/lobby`. */
export const lobbyContentSchema = z.object({
  viewer: z.enum(["guest", "player"]),
  /** In the order in which they are shown. Without any, the built-in banner is shown. */
  banners: z.array(bannerSchema),
  promotions: z.array(promotionSchema),
});

const publicContentSchema = z.array(
  z.object({
    text: z.string(),
    bold: z.boolean().optional(),
    italic: z.boolean().optional(),
    path: pathSchema.optional(),
    href: z.string().refine(isOutsideAddress, "Must be an encrypted address").optional(),
  }),
);

/** The answer of `GET /v1/pages/{slug}`. */
export const editorialPageSchema = z.object({
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  blocks: z.array(
    z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("heading"),
        level: z.union([z.literal(2), z.literal(3)]),
        content: publicContentSchema,
      }),
      z.object({ kind: z.literal("paragraph"), content: publicContentSchema }),
      z.object({
        kind: z.literal("list"),
        ordered: z.boolean(),
        items: z.array(publicContentSchema),
      }),
      z.object({ kind: z.literal("picture"), picture: publicPictureSchema }),
    ]),
  ),
  updatedAt: z.iso.datetime(),
});

/** The answer of `GET /v1/site`: what every page may show. */
export const siteSchema = z.object({
  notice: z.string().nullable(),
  contactAddress: z.string().nullable(),
  shareImage: publicPictureSchema.nullable(),
  season: z.object({
    id: z.string(),
    /** Null without a definition. The page then uses month and year. */
    name: z.string().nullable(),
    theme: z.string(),
    endsAt: z.iso.datetime(),
  }),
  pages: z.array(z.object({ slug: z.string(), title: z.string(), updatedAt: z.iso.datetime() })),
});

/** The answer of `GET /v1/preview`. */
export const previewSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("banner"), expiresAt: z.iso.datetime(), content: bannerSchema }),
  z.object({
    kind: z.literal("promotion"),
    expiresAt: z.iso.datetime(),
    content: promotionSchema,
  }),
  z.object({ kind: z.literal("page"), expiresAt: z.iso.datetime(), content: editorialPageSchema }),
]);

export type Target = z.infer<typeof targetSchema>;
export type BannerDocument = z.infer<typeof bannerDocumentSchema>;
export type PromotionDocument = z.infer<typeof promotionDocumentSchema>;
export type PageDocument = z.infer<typeof pageDocumentSchema>;
export type Banner = z.infer<typeof bannerSchema>;
export type Promotion = z.infer<typeof promotionSchema>;
export type LobbyContent = z.infer<typeof lobbyContentSchema>;
export type EditorialPage = z.infer<typeof editorialPageSchema>;
export type Site = z.infer<typeof siteSchema>;
export type Preview = z.infer<typeof previewSchema>;

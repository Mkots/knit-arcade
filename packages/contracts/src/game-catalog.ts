import { z } from "zod";

import { localizedText, pictureSchema } from "./publications.ts";

/** The permanent name of a game or a category in addresses. */
const slugSchema = z
  .string()
  .min(2)
  .max(40)
  .regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, "Must have lower-case letters, digits and hyphens");
const positionSchema = z.int().min(0).max(9999);
const catalogPicture = pictureSchema({ maxAlt: 200 });

/** A list in which nothing appears twice. The issue names each repetition by its position. */
function distinct<Item extends z.ZodType<string | number>>(item: Item) {
  return z.array(item).superRefine((values, context) => {
    for (const [index, value] of values.entries()) {
      if (values.indexOf(value) === index) continue;
      context.addIssue({ code: "custom", path: [index], message: "Is in the list already" });
    }
  });
}

/** What an administrator publishes about a game. */
export const gameDocumentSchema = z.strictObject({
  gameId: slugSchema,
  title: localizedText({ max: 40 }),
  shortDescription: localizedText({ max: 160 }),
  /** An empty line separates paragraphs. Markup has no meaning. */
  description: localizedText({ max: 4000 }),
  controls: localizedText({ max: 1000 }),
  categoryId: slugSchema,
  position: positionSchema,
  cover: z.strictObject({
    landscape: catalogPicture.refine(({ width, height }) => width > height, {
      message: "Must be wider than high",
    }),
    square: catalogPicture.refine(({ width, height }) => width === height, {
      message: "Must be as wide as high",
    }),
  }),
  screenshots: z.array(catalogPicture).max(5),
  /** The platform checks it with the rule of the game manifest. */
  entryUrl: z.string(),
  protocolVersions: distinct(z.int().min(1)).min(1),
  capabilities: distinct(z.string()),
  /** The rules on the Game Server. */
  module: z.strictObject({ id: slugSchema, major: z.int().min(1) }),
  maxScore: z.int().min(1).max(1_000_000),
  /** Only limits a result that is `completed`. */
  minDurationSeconds: z.int().min(0).max(900),
  inputs: distinct(z.enum(["keyboard", "mouse", "touch"])).min(1),
  state: z.enum(["published", "hidden", "retired"]),
});

export const gameCategoryDocumentSchema = z.strictObject({
  categoryId: slugSchema,
  name: localizedText({ max: 40 }),
  position: positionSchema,
});

/** A picture as a browser gets it. Without a text alternative, it is a decoration. */
export const publicPictureSchema = z.object({
  url: z.url(),
  width: z.int(),
  height: z.int(),
  /** For small screens. */
  small: z.object({ url: z.url(), width: z.int(), height: z.int() }).optional(),
  alt: z.string().nullable(),
});

const publicCategorySchema = z.object({ id: z.string(), name: z.string() });
const cardSchema = z.object({
  id: z.string(),
  title: z.string(),
  shortDescription: z.string(),
  cover: z.object({ landscape: publicPictureSchema, square: publicPictureSchema }),
  updatedAt: z.iso.datetime(),
});

/** The answer of `GET /v1/games`, in the order in which everything is shown. */
export const gameListSchema = z.object({
  /** Only those with at least one of the games. */
  categories: z.array(publicCategorySchema),
  games: z.array(cardSchema.extend({ categoryId: z.string() })),
});

const gameDetailsSchema = cardSchema.extend({
  version: z.int(),
  description: z.string(),
  controls: z.string(),
  category: publicCategorySchema,
  screenshots: z.array(publicPictureSchema),
  inputs: gameDocumentSchema.shape.inputs,
  /** In the form of the game manifest, whose rules the receiver applies before it opens a frame. */
  manifest: z.object({
    id: z.string(),
    title: z.string(),
    entryUrl: z.url(),
    protocolVersions: z.array(z.int()),
    capabilities: z.array(z.string()),
  }),
});

/** The answer of `GET /v1/games/{gameId}`. A game that was never published is `not_found`. */
export const gameAnswerSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("offered"), game: gameDetailsSchema }),
  z.object({
    status: z.literal("withdrawn"),
    game: z.object({ id: z.string(), title: z.string() }),
  }),
]);

export type GameDocument = z.infer<typeof gameDocumentSchema>;
export type GameCategoryDocument = z.infer<typeof gameCategoryDocumentSchema>;
export type PublicPicture = z.infer<typeof publicPictureSchema>;
export type GameList = z.infer<typeof gameListSchema>;
export type GameDetails = z.infer<typeof gameDetailsSchema>;
export type GameAnswer = z.infer<typeof gameAnswerSchema>;

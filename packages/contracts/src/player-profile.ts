import { z } from "zod";

import { publicPictureSchema } from "./game-catalog.ts";
import { itemRaritySchema, itemTypeSchema } from "./shop.ts";

/** Entries of the history on one page. The profile shows at most `MAX_TOURNAMENT_PAGES` of them. */
export const TOURNAMENTS_PER_PAGE = 10;
export const MAX_TOURNAMENT_PAGES = 5;

export const tournamentPageSchema = z.coerce.number().int().min(1).max(MAX_TOURNAMENT_PAGES);

/** The picture of an item is never a decoration. */
const itemPictureSchema = publicPictureSchema.extend({ alt: z.string().min(1) });

/** An item that somebody wears. It has no identifier. */
export const cosmeticSchema = z.object({ name: z.string(), picture: itemPictureSchema });

/** One of the sources of the profile. An empty list is available. */
const part = <Schema extends z.ZodType>(data: Schema) =>
  z.discriminatedUnion("status", [
    z.object({ status: z.literal("available"), data }),
    z.object({ status: z.literal("unavailable") }),
  ]);

const playedGameSchema = z.object({
  /** Only for a game on offer, for the link to it. */
  gameId: z.string().optional(),
  title: z.string(),
  offered: z.boolean(),
  sessions: z.int().positive(),
  bestScore: z.int().nonnegative(),
  bestPerformance: z.int().min(0).max(1000),
});

const tournamentEntrySchema = z.object({
  name: z.string(),
  /** Their titles. */
  games: z.array(z.string()),
  place: z.int().positive(),
  participants: z.int().positive(),
  /** The day in UTC of the last instant. */
  endedOn: z.iso.date(),
});

/** The answer of `GET /v1/players/{nickname}`: exactly what everybody may know about a player. */
export const publicProfileSchema = z.object({
  nickname: z.string(),
  /** Null in place of an item that cannot be read now. */
  appearance: z.object({
    avatar: cosmeticSchema.nullable(),
    frame: cosmeticSchema.nullable(),
    background: cosmeticSchema.nullable(),
  }),
  /** `YYYY-MM` in UTC. */
  registeredIn: z.string().regex(/^\d{4}-\d\d$/),
  level: part(
    z.object({
      season: z.object({ id: z.string(), name: z.string() }),
      level: z.int().positive(),
    }),
  ),
  /** The most played game first. */
  games: part(z.array(playedGameSchema)),
  tournaments: part(
    z.object({
      page: z.int().positive(),
      /** 0 without any tournament. */
      pages: z.int().min(0).max(MAX_TOURNAMENT_PAGES),
      entries: z.array(tournamentEntrySchema),
    }),
  ),
  achievements: part(
    z.array(z.object({ title: z.string(), tier: z.enum(["bronze", "silver", "gold"]) })),
  ),
});

/** What a player wears: the body and the answer of `PUT /v1/profile/appearance`. */
export const appearanceSchema = z.object({
  avatarId: z.uuid().toLowerCase(),
  frameId: z.uuid().toLowerCase(),
  backgroundId: z.uuid().toLowerCase(),
});

/** The answer of `GET /v1/profile`. */
export const ownProfileSchema = z.object({
  nickname: z.string(),
  appearance: appearanceSchema,
  /** Everything to choose from, by type and name. */
  items: z.array(
    z.object({
      id: z.uuid(),
      type: itemTypeSchema,
      name: z.string(),
      rarity: itemRaritySchema,
      starter: z.boolean(),
      picture: itemPictureSchema,
    }),
  ),
});

/** `details` of `item_not_owned` and `item_type_mismatch`: the first place that is wrong. */
export const wrongPlaceDetailsSchema = z.object({ place: itemTypeSchema });

export type Cosmetic = z.infer<typeof cosmeticSchema>;
export type PublicProfile = z.infer<typeof publicProfileSchema>;
export type Appearance = z.infer<typeof appearanceSchema>;
export type OwnProfile = z.infer<typeof ownProfileSchema>;

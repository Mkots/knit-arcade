import { z } from "zod";

import { publicPictureSchema } from "./game-catalog.ts";
import { seasonIdSchema } from "./season.ts";
import { itemTypeSchema } from "./shop.ts";

// XP and levels for browsers and as documents of the CMS. See specs/011-progression/contracts.

export const TOP_LEVEL = 60;
/** The levels with an item and a booster. */
export const ITEM_LEVELS: readonly number[] = Array.from(
  { length: 12 },
  (_, index) => 5 * (index + 1),
);

const instant = z.iso.datetime({ precision: 3 });
const xp = z.int().nonnegative();
const rewardedLevel = z.int().min(2).max(TOP_LEVEL);

export const xpSourceSchema = z.enum([
  "session",
  "active_day",
  "quest",
  "achievement_tier",
  "tournament_participation",
  "tournament_place",
]);

/** A document of the kind `level-track`. Amounts of beads and XP are the same in every season and are no fields. */
export const levelTrackDocumentSchema = z.strictObject({
  title: z.string().min(1).max(80),
  items: z.array(
    z.strictObject({
      level: z.literal([...ITEM_LEVELS]),
      itemId: z.uuid().toLowerCase(),
    }),
  ),
});

/** The answer of `GET /v1/progression`: the running season of the player. */
export const progressionSchema = z.object({
  now: instant,
  season: z.object({
    id: seasonIdSchema,
    /** Excluded. */
    endsAt: instant,
  }),
  level: z.int().min(1).max(TOP_LEVEL),
  xp,
  levelXp: xp,
  /** Null at the last level. */
  nextLevelXp: xp.nullable(),
  levels: z.array(
    z.object({
      level: rewardedLevel,
      xp,
      state: z.enum(["received", "ahead"]),
      beads: z.int().positive(),
      booster: z.boolean(),
      item: z
        .object({
          name: z.string(),
          type: itemTypeSchema,
          image: publicPictureSchema,
          /** The player owned the item and got stitches instead. */
          compensated: z.boolean(),
        })
        .nullable(),
    }),
  ),
  sources: z.array(z.object({ source: xpSourceSchema, xp })),
});

/** What a settlement stores about the XP of its session. It never changes, so names are there in every language. */
export const sessionProgressSchema = z.object({
  xp: z.int().positive(),
  boosted: z.boolean(),
  activeDayXp: xp,
  levels: z.array(
    z.object({
      level: rewardedLevel,
      beads: z.int().positive(),
      booster: z.boolean(),
      item: z
        .object({ name: z.record(z.string(), z.string()), compensated: z.boolean() })
        .nullable(),
    }),
  ),
});

export type XpSource = z.infer<typeof xpSourceSchema>;
export type LevelTrackDocument = z.infer<typeof levelTrackDocumentSchema>;
export type Progression = z.infer<typeof progressionSchema>;
export type LevelOfPlayer = Progression["levels"][number];
export type SessionProgress = z.infer<typeof sessionProgressSchema>;

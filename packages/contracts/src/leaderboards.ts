import { z } from "zod";

import { cosmeticSchema } from "./player-profile.ts";
import { TOP_LEVEL } from "./progression.ts";
import { seasonIdSchema } from "./season.ts";

// Rankings for browsers. See specs/016-leaderboards/contracts/http-api.md.

/** The places of the season ranking that everybody sees, and those of a game. */
export const SEASON_PLACES = 100;
export const GAME_PLACES = 50;

const instant = z.iso.datetime({ precision: 3 });
const place = z.int().positive();

/** Nothing in it identifies the account. A picture is null while its item cannot be read. */
const rankedPlayerSchema = z.object({
  nickname: z.string(),
  avatar: cosmeticSchema.nullable(),
  frame: cosmeticSchema.nullable(),
});

const seasonEntrySchema = z.object({
  place,
  /** Null for a former player, only in a final season. Level and XP are null as well then. */
  player: rankedPlayerSchema.nullable(),
  level: z.int().min(1).max(TOP_LEVEL).nullable(),
  xp: z.int().positive().nullable(),
  isOwn: z.boolean(),
});

/** The answer of `GET /v1/leaderboards/season`. */
export const seasonRankingSchema = z.object({
  season: z.object({
    id: seasonIdSchema,
    state: z.enum(["running", "provisional", "final"]),
    /** Excluded. */
    endsAt: instant,
  }),
  entries: z.array(seasonEntrySchema).max(SEASON_PLACES),
  /** Null for a guest. */
  own: z
    .object({
      place: place.nullable(),
      /** Only for a place that is not in `entries`. */
      neighbours: z.array(seasonEntrySchema).max(5),
    })
    .nullable(),
});

const gameEntrySchema = z.object({
  place,
  player: rankedPlayerSchema,
  score: z.int().positive(),
  isOwn: z.boolean(),
});

/** The answer of `GET /v1/leaderboards/games/{gameId}`, always about the running season. */
export const gameRankingSchema = z.object({
  gameId: z.string(),
  season: z.object({ id: seasonIdSchema, endsAt: instant }),
  entries: z.array(gameEntrySchema).max(GAME_PLACES),
  /** Null for a guest. */
  own: z.object({ place: place.nullable(), score: z.int().positive().nullable() }).nullable(),
});

export type RankedPlayer = z.infer<typeof rankedPlayerSchema>;
export type SeasonEntry = z.infer<typeof seasonEntrySchema>;
export type SeasonRanking = z.infer<typeof seasonRankingSchema>;
export type GameEntry = z.infer<typeof gameEntrySchema>;
export type GameRanking = z.infer<typeof gameRankingSchema>;

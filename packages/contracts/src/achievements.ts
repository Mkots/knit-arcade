import { z } from "zod";

import { publicPictureSchema } from "./game-catalog.ts";
import { localizedText, optionalField, pictureSchema } from "./publications.ts";
import { seasonIdSchema } from "./season.ts";

// Achievements for browsers and as documents of the CMS. See specs/012-achievements/data-model.md and contracts/http-api.md.

const instant = z.iso.datetime({ precision: 3 });

export const ACHIEVEMENT_TIERS = ["bronze", "silver", "gold"] as const;
const tierSchema = z.enum(ACHIEVEMENT_TIERS);

/** What an achievement can measure. The list is closed, so that every condition can be tested and explained. */
export const achievementMetricSchema = z.enum([
  "settled_sessions",
  "best_performance",
  "distinct_games",
  "active_days",
  "tournaments_entered",
  "tournaments_won",
  "level_reached",
]);

const performanceSchema = z.int().min(1).max(1000);
const thresholdSchema = z.int().min(1).max(100_000);

/** A document of the kind `achievement`. Rewards are the same for all achievements and are no fields. */
export const achievementDocumentSchema = z.strictObject({
  title: localizedText({ max: 60 }),
  description: localizedText({ max: 200 }),
  picture: optionalField(pictureSchema({ maxAlt: 200 })),
  sortOrder: z.int().min(0).max(1000),
  metric: achievementMetricSchema,
  gameId: optionalField(z.string().min(1).max(100)),
  minimumPerformance: optionalField(performanceSchema),
  period: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("permanent") }),
    z.strictObject({ kind: z.literal("season") }),
    /** From the start of one day in UTC to the start of another one. */
    z.strictObject({ kind: z.literal("window"), startsOn: z.iso.date(), endsOn: z.iso.date() }),
  ]),
  thresholds: z.strictObject({
    bronze: thresholdSchema,
    silver: thresholdSchema,
    gold: thresholdSchema,
  }),
});

const achievementSchema = z.object({
  id: z.uuid(),
  state: z.enum(["open", "ended"]),
  title: z.string(),
  description: z.string(),
  picture: publicPictureSchema.nullable(),
  metric: achievementMetricSchema,
  gameId: z.string().nullable(),
  minimumPerformance: performanceSchema.nullable(),
  period: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("permanent") }),
    z.object({ kind: z.literal("season"), seasonId: seasonIdSchema, endsAt: instant }),
    z.object({ kind: z.literal("window"), startsAt: instant, endsAt: instant }),
  ]),
  countsFrom: instant,
  /** Null for a guest. */
  value: z.int().nonnegative().nullable(),
  /** Always all three, from bronze to gold. */
  tiers: z
    .array(
      z.object({
        tier: tierSchema,
        threshold: thresholdSchema,
        reward: z.object({
          stitches: z.int().positive(),
          loyaltyBoosters: z.int().nonnegative(),
          xp: z.int().positive(),
        }),
        unlockedAt: instant.nullable(),
      }),
    )
    .length(ACHIEVEMENT_TIERS.length),
});

/** The answer of `GET /v1/achievements`. */
export const achievementListSchema = z.object({ achievements: z.array(achievementSchema) });

export type AchievementTier = z.infer<typeof tierSchema>;
export type AchievementMetric = z.infer<typeof achievementMetricSchema>;
export type AchievementDocument = z.infer<typeof achievementDocumentSchema>;
export type Achievement = z.infer<typeof achievementSchema>;
export type AchievementList = z.infer<typeof achievementListSchema>;

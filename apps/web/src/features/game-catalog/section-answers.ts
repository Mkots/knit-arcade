import { z } from "zod";

// What this page reads of the answers of 016, 012 and 021. The complete contracts come to packages/contracts with those features.

const instant = z.iso.datetime();

export const rankingSchema = z.object({
  entries: z.array(
    z.object({
      place: z.int(),
      /** Null for a former player. */
      player: z.object({ nickname: z.string() }).nullable(),
      score: z.int(),
      isOwn: z.boolean(),
    }),
  ),
});

export const achievementsSchema = z.object({
  achievements: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      description: z.string(),
      /** Null for a guest. */
      value: z.int().nullable(),
      tiers: z.array(
        z.object({
          tier: z.enum(["bronze", "silver", "gold"]),
          threshold: z.int(),
          unlockedAt: instant.nullable(),
        }),
      ),
      period: z.object({ seasonId: z.string().optional() }),
    }),
  ),
});

export const tournamentsSchema = z.object({
  tournaments: z.array(z.object({ id: z.string(), name: z.string(), endsAt: instant })),
});

export type Ranking = z.infer<typeof rankingSchema>;
export type Achievement = z.infer<typeof achievementsSchema>["achievements"][number];
export type Tournament = z.infer<typeof tournamentsSchema>["tournaments"][number];

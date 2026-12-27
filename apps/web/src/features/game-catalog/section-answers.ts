import { tournamentSummarySchema } from "@knit-arcade/contracts";
import { z } from "zod";

// What this page reads of the answers of 012. The complete contract comes to packages/contracts with that feature.

const instant = z.iso.datetime();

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

/** What this page reads of the answer about tournaments. */
export const tournamentsSchema = z.object({
  tournaments: z.array(tournamentSummarySchema.pick({ id: true, name: true, endsAt: true })),
});

export type Achievement = z.infer<typeof achievementsSchema>["achievements"][number];
export type Tournament = z.infer<typeof tournamentsSchema>["tournaments"][number];

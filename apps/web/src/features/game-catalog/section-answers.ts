import { z } from "zod";

// What this page reads of the answers of 016 and 021. The complete contracts come to packages/contracts with those features.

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

export const tournamentsSchema = z.object({
  tournaments: z.array(z.object({ id: z.string(), name: z.string(), endsAt: instant })),
});

export type Ranking = z.infer<typeof rankingSchema>;
export type Tournament = z.infer<typeof tournamentsSchema>["tournaments"][number];

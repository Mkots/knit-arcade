import { tournamentSummarySchema } from "@knit-arcade/contracts";
import { z } from "zod";

/** What this page reads of the answer about tournaments. */
export const tournamentsSchema = z.object({
  tournaments: z.array(tournamentSummarySchema.pick({ id: true, name: true, endsAt: true })),
});

export type Tournament = z.infer<typeof tournamentsSchema>["tournaments"][number];

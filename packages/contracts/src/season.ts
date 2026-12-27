import { z } from "zod";

import { localizedText, optionalField } from "./publications.ts";

// Seasons for browsers and as documents of the CMS. See specs/026-seasons/contracts.

export const SEASON_THEMES = ["classic", "spring", "summer", "autumn", "winter"] as const;
export const DEFAULT_THEME = "classic";

export const seasonIdSchema = z
  .string()
  .regex(/^\d{4}-(?:0[1-9]|1[0-2])$/, "Must be a month in the form YYYY-MM");

/** A document of the kind `season`. Dates and coefficients follow from the month and are no fields. */
export const seasonDocumentSchema = z.strictObject({
  seasonId: seasonIdSchema,
  name: localizedText({ min: 3, max: 60 }),
  description: optionalField(localizedText({ max: 500 })),
  theme: z.enum(SEASON_THEMES),
  /** `null` stands for the default track. */
  levelTrackId: optionalField(z.uuid().toLowerCase()),
});

const instant = z.iso.datetime({ precision: 3 });
/** `null` without a definition. The page then uses month and year. */
const nameSchema = z.string().nullable();

export const seasonAnswerSchema = z.object({
  now: instant,
  season: z.object({
    id: seasonIdSchema,
    name: nameSchema,
    description: z.string().nullable(),
    // A later release may have more of them.
    theme: z.enum(SEASON_THEMES).catch(DEFAULT_THEME),
    startsAt: instant,
    /** Excluded. */
    endsAt: instant,
  }),
  previous: z
    .object({ id: seasonIdSchema, name: nameSchema, state: z.enum(["closing", "finalized"]) })
    .nullable(),
});

export const seasonResultsSchema = z.object({
  results: z.array(
    z.object({
      seasonId: seasonIdSchema,
      name: nameSchema,
      level: z.int().positive(),
      xp: z.int().positive(),
      /** `null` for an account that was blocked at the closing. */
      place: z.int().positive().nullable(),
      /** For the season after this one, in permille. */
      nextMultiplier: z.int().positive(),
    }),
  ),
  nextBefore: seasonIdSchema.nullable(),
});

export type SeasonTheme = (typeof SEASON_THEMES)[number];
export type SeasonDocument = z.infer<typeof seasonDocumentSchema>;
export type SeasonAnswer = z.infer<typeof seasonAnswerSchema>;
export type SeasonResults = z.infer<typeof seasonResultsSchema>;

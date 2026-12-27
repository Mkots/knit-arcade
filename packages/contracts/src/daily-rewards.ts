import { z } from "zod";

import { publicPictureSchema } from "./game-catalog.ts";
import { localizedText, optionalField, pictureSchema } from "./publications.ts";

const instantSchema = z.iso.datetime({ precision: 3 });
const monthSchema = z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/, "Must be a month as YYYY-MM");

export const boosterKindSchema = z.enum(["xp", "loyalty"]);

/** The pictures of a calendar are decoration. Everything that a player has to know is in the texts and the rewards. */
const decorationSchema = pictureSchema({ maxAlt: 200 }).extend({ alt: z.null() });

/** What an administrator publishes about a month. No field changes a reward or a price. */
export const calendarDocumentSchema = z.strictObject({
  month: monthSchema,
  title: localizedText({ max: 60 }),
  description: localizedText({ max: 300 }),
  picture: decorationSchema,
  days: optionalField(
    z.array(
      z.strictObject({
        day: z.int().min(1).max(31),
        text: optionalField(localizedText({ max: 120 })),
        picture: optionalField(decorationSchema),
      }),
    ),
  ),
});

/** A day that exists, in UTC. */
export const calendarDaySchema = z.iso.date();

const dayRewardSchema = z.object({
  stitches: z.int().positive(),
  booster: boosterKindSchema.nullable(),
});

export const dayStateSchema = z.enum([
  "claimed",
  "bought_back",
  "available",
  "missed",
  "upcoming",
  "before_registration",
]);

/** The answer of `GET /v1/calendar`: the current month of the player. */
export const calendarSchema = z.object({
  now: instantSchema,
  month: monthSchema,
  today: calendarDaySchema,
  /** The ends are excluded. */
  dayEndsAt: instantSchema,
  monthEndsAt: instantSchema,
  stitchBalance: z.int().nonnegative(),
  /** Null for a month without a definition. */
  theme: z
    .object({ title: z.string(), description: z.string(), picture: publicPictureSchema })
    .nullable(),
  days: z.array(
    z.object({
      day: calendarDaySchema,
      reward: dayRewardSchema,
      state: dayStateSchema,
      /** In stitches, only for a missed day. */
      price: z.int().positive().nullable(),
      text: z.string().nullable(),
      picture: publicPictureSchema.nullable(),
    }),
  ),
});

/** The answer to a claim and to buying back. */
export const receivedDaySchema = z.object({
  day: calendarDaySchema,
  way: z.enum(["claimed", "bought_back"]),
  /** Null for a claim. */
  price: z.int().positive().nullable(),
  reward: z.object({
    stitches: z.int().positive(),
    booster: z
      .object({ kind: boosterKindSchema, startsAt: instantSchema, endsAt: instantSchema })
      .nullable(),
  }),
});

/** When the last booster of a kind ends, or null if none is active. */
const activeBoosterSchema = z.object({ endsAt: instantSchema }).nullable();

/** The answer of `GET /v1/boosters`. */
export const boostersSchema = z.object({
  now: instantSchema,
  /** The strength of every booster. */
  permille: z.int().positive(),
  xp: activeBoosterSchema,
  loyalty: activeBoosterSchema,
});

export type BoosterKind = z.infer<typeof boosterKindSchema>;
export type CalendarDocument = z.infer<typeof calendarDocumentSchema>;
export type DayState = z.infer<typeof dayStateSchema>;
export type Calendar = z.infer<typeof calendarSchema>;
export type CalendarDay = Calendar["days"][number];
export type ReceivedDay = z.infer<typeof receivedDaySchema>;
export type Boosters = z.infer<typeof boostersSchema>;

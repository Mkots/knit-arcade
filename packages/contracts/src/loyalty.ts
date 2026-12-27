import { z } from "zod";

import { calendarDaySchema } from "./daily-rewards.ts";
import { seasonIdSchema } from "./season.ts";

// The stitches of a player and how they came about. See specs/009-loyalty/contracts/http-api.md.

const instant = z.iso.datetime({ precision: 3 });
const permille = z.int().min(1000).max(1500);
const levelSchema = z.int().positive();

export const loyaltySchema = z.object({
  now: instant,
  multiplier: z.object({
    /** The running season. */
    seasonId: seasonIdSchema,
    permille,
    /** False while the season before is being closed. */
    final: z.boolean(),
    /** The result that it follows from. */
    basedOn: z.object({ seasonId: seasonIdSchema, level: levelSchema }).nullable(),
  }),
  /** Today in UTC. */
  activeDay: z.object({ day: calendarDaySchema, granted: z.boolean() }),
  forecast: z.discriminatedUnion("status", [
    z.object({
      status: z.literal("available"),
      level: levelSchema,
      permille,
      /** No level gives more. */
      largest: z.boolean(),
    }),
    z.object({ status: z.literal("unavailable") }),
  ]),
});

export const loyaltyCauseSchema = z.enum(["session", "active_day", "tournament_entry"]);

export const loyaltyGrantSchema = z.object({
  id: z.uuid(),
  cause: loyaltyCauseSchema,
  /** The session or the tournament. For an active day, the session that caused it. */
  referenceId: z.uuid(),
  decidedAt: instant,
  base: z.int().positive(),
  multiplier: permille,
  booster: permille,
  /** What was paid at once. */
  amount: z.int().positive(),
  /** The multiplier was not final yet, so a difference may follow. */
  provisional: z.boolean(),
  /** What a final multiplier added later. */
  correction: z.object({ multiplier: permille, amount: z.int().nonnegative() }).nullable(),
});

export const loyaltyGrantsSchema = z.object({
  grants: z.array(loyaltyGrantSchema).max(20),
  /** `after` for the next page, or null on the last one. */
  nextAfter: z.uuid().nullable(),
});

export type Loyalty = z.infer<typeof loyaltySchema>;
export type LoyaltyCause = z.infer<typeof loyaltyCauseSchema>;
export type LoyaltyGrant = z.infer<typeof loyaltyGrantSchema>;
export type LoyaltyGrants = z.infer<typeof loyaltyGrantsSchema>;

import { z } from "zod";

import { refundReasonSchema, stakeSchema } from "./game-sessions.ts";
import { xpSourceSchema } from "./progression.ts";
import { seasonIdSchema } from "./season.ts";
import { sessionOutcomeSchema } from "./session-reports.ts";

// What a module of the Platform API tells others. See specs/007-game-sessions/contracts/domain-events.md.

const instant = z.iso.datetime({ precision: 3 });

/** The envelope of every event. It never leaves the process and its database, so instants are dates. */
export const domainEventSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  version: z.int().positive(),
  occurredAt: z.date(),
  accountId: z.uuid().nullable(),
  payload: z.record(z.string(), z.unknown()),
});

const sessionSchema = z.object({
  gameSessionId: z.uuid(),
  gameId: z.string(),
  tournamentId: z.uuid().nullable(),
  chargedAt: instant,
  stake: stakeSchema,
});

export const gameSessionSettledSchema = sessionSchema.extend({
  definitionVersion: z.int().nonnegative(),
  settledAt: instant,
  continuesApplied: z.int().min(0).max(2),
  spend: z.int().positive(),
  outcome: sessionOutcomeSchema,
  score: z.int().nonnegative(),
  performance: z.int().min(0).max(1000),
  payout: z.int().nonnegative(),
  durationMs: z.int().nonnegative(),
});

export const gameSessionRefundedSchema = sessionSchema.extend({
  refundedAt: instant,
  amount: z.int().positive(),
  reason: refundReasonSchema,
});

/** The result of a tournament. See specs/021-tournaments/data-model.md. */
export const tournamentFinalizedSchema = z.object({
  tournamentId: z.uuid(),
  /** A text for each language. */
  name: z.record(z.string(), z.string()),
  games: z.array(z.string()).min(1).max(3),
  endedAt: instant,
  /** Only those with a place. */
  participants: z.int().nonnegative(),
  /** Everybody with a place, in this order. */
  ranked: z.array(
    z.object({
      accountId: z.uuid(),
      place: z.int().positive(),
      score: z.int().nonnegative(),
    }),
  ),
  /** Everybody who paid, also without a place. */
  entries: z.array(
    z.object({ accountId: z.uuid(), entryId: z.uuid(), amount: z.int().positive() }),
  ),
});

/** The results of a season are final. See specs/026-seasons/data-model.md. */
export const seasonFinalizedSchema = z.object({
  seasonId: seasonIdSchema,
  nextSeasonId: seasonIdSchema,
  finalizedAt: instant,
  /** How many players have a result. */
  participants: z.int().nonnegative(),
});

/** An award of XP. `seasonXp` is the sum after it, and may be outdated when the event arrives. See specs/011-progression/data-model.md. */
const xpAwardedSchema = z.object({
  seasonId: seasonIdSchema,
  source: xpSourceSchema,
  sourceId: z.string(),
  xp: z.int().positive(),
  seasonXp: z.int().positive(),
});

/** A level that an award reached. An award of several levels has one event for each. */
export const levelReachedSchema = z.object({
  seasonId: seasonIdSchema,
  level: z.int().min(2),
  source: xpSourceSchema,
  sourceId: z.string(),
});

/** The envelope says everything. Nothing about the person is left at this time. */
const accountClosedSchema = z.object({});

/** The schema of the payload for each name and version. Every producer adds its events here. */
export const domainEventPayloads: Readonly<
  Record<string, Readonly<Record<number, z.ZodType<Record<string, unknown>>>>>
> = {
  "account.closed": { 1: accountClosedSchema },
  "game_session.settled": { 1: gameSessionSettledSchema },
  "game_session.refunded": { 1: gameSessionRefundedSchema },
  "level.reached": { 1: levelReachedSchema },
  "season.finalized": { 1: seasonFinalizedSchema },
  "tournament.finalized": { 1: tournamentFinalizedSchema },
  "xp.awarded": { 1: xpAwardedSchema },
};

export type DomainEvent = z.infer<typeof domainEventSchema>;
export type GameSessionSettled = z.infer<typeof gameSessionSettledSchema>;
export type GameSessionRefunded = z.infer<typeof gameSessionRefundedSchema>;
export type SeasonFinalized = z.infer<typeof seasonFinalizedSchema>;
export type TournamentFinalized = z.infer<typeof tournamentFinalizedSchema>;

import { z } from "zod";

import { refundReasonSchema, stakeSchema } from "./game-sessions.ts";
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

/** The envelope says everything. Nothing about the person is left at this time. */
const accountClosedSchema = z.object({});

/** The schema of the payload for each name and version. Every producer adds its events here. */
export const domainEventPayloads: Readonly<
  Record<string, Readonly<Record<number, z.ZodType<Record<string, unknown>>>>>
> = {
  "account.closed": { 1: accountClosedSchema },
  "game_session.settled": { 1: gameSessionSettledSchema },
  "game_session.refunded": { 1: gameSessionRefundedSchema },
};

export type DomainEvent = z.infer<typeof domainEventSchema>;
export type GameSessionSettled = z.infer<typeof gameSessionSettledSchema>;
export type GameSessionRefunded = z.infer<typeof gameSessionRefundedSchema>;

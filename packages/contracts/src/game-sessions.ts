import { z } from "zod";

import { sessionProgressSchema } from "./progression.ts";
import { sessionFailureReportSchema, sessionOutcomeSchema } from "./session-reports.ts";

// Paid sessions as the browser of their player sees them. See specs/007-game-sessions/contracts/http-api.md.

const instant = z.iso.datetime({ precision: 3 });
const beads = z.int().nonnegative();
const continueNumberSchema = z.union([z.literal(1), z.literal(2)]);

export const stakeSchema = z.union([z.literal(10), z.literal(20), z.literal(50), z.literal(100)]);

export const gameSessionStateSchema = z.enum([
  "charged",
  "active",
  "awaiting_continue",
  "settled",
  "refunded",
]);

export const refundReasonSchema = z.enum([
  "not_started",
  "lease_expired",
  "player_cancelled",
  ...sessionFailureReportSchema.shape.reason.options,
]);

export const gameSessionSchema = z.object({
  id: z.uuid(),
  game: z.object({ id: z.string(), title: z.string() }),
  state: gameSessionStateSchema,
  /** The page checks the rest with `gameManifestSchema` of the game protocol before it opens a frame. */
  manifest: z.looseObject({ id: z.string() }).nullable(),
  stake: stakeSchema,
  tournamentId: z.uuid().nullable(),
  chargedAt: instant,
  startedAt: instant.nullable(),
  endedAt: instant.nullable(),
  continues: z
    .array(
      z.object({
        number: continueNumberSchema,
        price: beads,
        state: z.enum(["bought", "applied", "returned"]),
      }),
    )
    .max(2),
  offer: z.object({ number: continueNumberSchema, price: beads, expiresAt: instant }).nullable(),
  result: z
    .object({
      outcome: sessionOutcomeSchema,
      score: z.int().nonnegative(),
      performance: z.int().min(0).max(1000),
      durationMs: z.int().nonnegative(),
      spend: beads,
      payout: beads,
      returned: beads,
    })
    .nullable(),
  /** What the features stored that took part in the settlement, or null for one that did not. Each one owns its other fields. */
  effects: z
    .object({
      loyalty: z
        .looseObject({ stitches: z.int().nonnegative(), provisional: z.boolean().optional() })
        .nullable(),
      progression: sessionProgressSchema.nullable(),
      tournament: z.looseObject({ performance: z.int().nonnegative() }).nullable(),
    })
    .nullable(),
  refund: z.object({ reason: refundReasonSchema, amount: beads }).nullable(),
});

/** A body with the fields of both forms is refused. */
export const startGameSessionSchema = z.union([
  z.object({
    gameId: z.string().min(1).max(80),
    stake: stakeSchema,
    tournamentId: z.uuid().nullable(),
    extraAttemptOf: z.never().optional(),
  }),
  z.object({
    extraAttemptOf: z.uuid(),
    gameId: z.never().optional(),
    stake: z.never().optional(),
    tournamentId: z.never().optional(),
  }),
]);

export const startedGameSessionSchema = z.object({
  session: gameSessionSchema,
  /** Null if a repeated start finds a session that has ended. */
  ticket: z.string().nullable(),
});

export const gameSessionQuerySchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("open") }),
  z.object({ state: z.literal("ended"), cursor: z.string().min(1).max(200).optional() }),
]);

export const openGameSessionsSchema = z.object({ sessions: z.array(gameSessionSchema).max(1) });

export const endedGameSessionsSchema = z.object({
  sessions: z.array(gameSessionSchema).max(20),
  nextCursor: z.string().nullable(),
});

export const gameSessionTicketsSchema = z.object({
  ticket: z.string(),
  continueTicket: z.string().nullable(),
});

export const buyContinueSchema = z.object({ number: continueNumberSchema });

export const boughtContinueSchema = z.object({
  session: gameSessionSchema,
  /** Null if a repeated purchase finds the continue applied, or the session ended. */
  continueTicket: z.string().nullable(),
});

export const cancelledGameSessionSchema = z.object({ session: gameSessionSchema });

/** Details of the code `session_open`. */
export const openSessionDetailsSchema = z.object({ sessionId: z.uuid(), gameId: z.string() });

/** Details of the code `tournament_not_available`. */
export const tournamentRefusalDetailsSchema = z.object({
  reason: z.enum(["not_entered", "not_running", "game_not_included"]),
});

export type Stake = z.infer<typeof stakeSchema>;
export type GameSessionState = z.infer<typeof gameSessionStateSchema>;
export type RefundReason = z.infer<typeof refundReasonSchema>;
export type GameSession = z.infer<typeof gameSessionSchema>;
export type SessionEffects = NonNullable<GameSession["effects"]>;
export type StartGameSession = z.infer<typeof startGameSessionSchema>;
export type StartedGameSession = z.infer<typeof startedGameSessionSchema>;
export type GameSessionQuery = z.infer<typeof gameSessionQuerySchema>;
export type OpenGameSessions = z.infer<typeof openGameSessionsSchema>;
export type EndedGameSessions = z.infer<typeof endedGameSessionsSchema>;
export type GameSessionTickets = z.infer<typeof gameSessionTicketsSchema>;
export type BuyContinue = z.infer<typeof buyContinueSchema>;
export type BoughtContinue = z.infer<typeof boughtContinueSchema>;
export type CancelledGameSession = z.infer<typeof cancelledGameSessionSchema>;
export type OpenSessionDetails = z.infer<typeof openSessionDetailsSchema>;
export type TournamentRefusalDetails = z.infer<typeof tournamentRefusalDetailsSchema>;

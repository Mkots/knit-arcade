import { z } from "zod";

// The reports of the Game Server about paid sessions, and the answers of the Platform API.
// See specs/007-game-sessions/contracts/session-reports.md.

const instanceId = z.uuid();
const continueNumberSchema = z.union([z.literal(1), z.literal(2)]);
const continuesApplied = z.int().min(0).max(2);

export const sessionOutcomeSchema = z.enum(["completed", "defeated", "abandoned"]);

export const sessionStartReportSchema = z.object({
  instanceId,
  moduleVersion: z.string().regex(/^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/),
});

/** Durations count from the arrival of the answer. */
export const sessionStartAnswerSchema = z.object({
  /** Below 0 if the start is repeated later than 870 seconds after the charge. */
  remainingSeconds: z.int(),
  offerSeconds: z.int().nonnegative(),
  leaseSeconds: z.int(),
  renewEverySeconds: z.int().positive(),
  disconnectSeconds: z.int().positive(),
  maxContinues: z.int().nonnegative(),
});

const leaseSchema = z.object({
  instanceId,
  sequence: z.int().nonnegative(),
  continuesApplied,
});

export const sessionLeaseReportSchema = z.discriminatedUnion("phase", [
  leaseSchema.extend({ phase: z.enum(["running", "paused"]) }),
  leaseSchema.extend({
    phase: z.literal("awaiting_continue"),
    offer: z.object({ number: continueNumberSchema }),
  }),
]);

export const sessionLeaseAnswerSchema = z.object({
  leaseSeconds: z.int(),
  offer: z
    .object({
      number: continueNumberSchema,
      buySeconds: z.int().nonnegative(),
      holdSeconds: z.int().nonnegative(),
    })
    .nullable(),
});

const MAX_METRICS = 20;

export const sessionResultReportSchema = z.object({
  instanceId,
  resultId: z.uuid(),
  outcome: sessionOutcomeSchema,
  /** The Platform API also compares it with the highest score of the game. */
  score: z.int().nonnegative(),
  performance: z.int().min(0).max(1000),
  continuesApplied,
  durationMs: z.int().min(0).max(900_000),
  metrics: z
    .record(z.string().max(40), z.number())
    .refine((metrics) => Object.keys(metrics).length <= MAX_METRICS, "Must have at most 20 names"),
});

export const sessionResultAnswerSchema = z.object({ state: z.literal("settled") });

export const sessionFailureReportSchema = z.object({
  instanceId,
  reason: z.enum(["module_crash", "module_unresponsive", "server_shutdown"]),
});

export const sessionFailureAnswerSchema = z.object({ state: z.literal("refunded") });

/** The codes of a final refusal. Everything else is repeated. */
export const sessionReportErrorCodeSchema = z.enum([
  "invalid_request",
  "invalid_credential",
  "not_found",
  "not_started",
  "wrong_instance",
  "session_closed",
  "idempotency_conflict",
  "invalid_result",
]);

export type SessionOutcome = z.infer<typeof sessionOutcomeSchema>;
export type SessionStartReport = z.infer<typeof sessionStartReportSchema>;
export type SessionStartAnswer = z.infer<typeof sessionStartAnswerSchema>;
export type SessionLeaseReport = z.infer<typeof sessionLeaseReportSchema>;
export type SessionLeaseAnswer = z.infer<typeof sessionLeaseAnswerSchema>;
export type SessionResultReport = z.infer<typeof sessionResultReportSchema>;
export type SessionResultAnswer = z.infer<typeof sessionResultAnswerSchema>;
export type SessionFailureReport = z.infer<typeof sessionFailureReportSchema>;
export type SessionFailureAnswer = z.infer<typeof sessionFailureAnswerSchema>;
export type SessionReportErrorCode = z.infer<typeof sessionReportErrorCodeSchema>;

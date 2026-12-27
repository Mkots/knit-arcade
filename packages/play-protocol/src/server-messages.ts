import { z } from "zod";

const countSchema = z.int().nonnegative();
const viewSchema = z.unknown().refine((view) => view !== undefined, "Must have a value");

const offerSchema = z.object({
  number: z.int().positive(),
  /** With this one. */
  continuesLeft: z.int().positive(),
  /** How long the player can buy. */
  expiresInMs: countSchema,
});

/** The close code of each reason for the end of a connection. */
export const BYE_CLOSE_CODES = {
  ended: 1000,
  replaced: 1000,
  hello_timeout: 4400,
  invalid_message: 4400,
  message_too_large: 1009,
  unknown_game: 4404,
  version_mismatch: 4404,
  ticket_invalid: 4401,
  ticket_expired: 4401,
  ticket_used: 4401,
  unknown_session: 4404,
  server_full: 4429,
  demo_limit: 4429,
  game_unavailable: 4503,
  unavailable: 4503,
  failed: 4500,
  session_closed: 4409,
  shutdown: 1001,
} as const;

export type ByeReason = keyof typeof BYE_CLOSE_CODES;

function isByeReason(value: string): value is ByeReason {
  return Object.hasOwn(BYE_CLOSE_CODES, value);
}

export const serverMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("welcome"),
    mode: z.enum(["demo", "paid"]),
    resumed: z.boolean(),
    phase: z.enum(["running", "awaiting_continue"]),
    /** The last command that was handled. The next one has the number after it. */
    ack: countSchema,
    serverSeq: countSchema,
    view: viewSchema,
    sessionLeftMs: countSchema,
    interruptionLeftMs: countSchema,
    offer: offerSchema.optional(),
  }),
  z.object({
    type: z.literal("state"),
    serverSeq: countSchema,
    ack: countSchema,
    view: viewSchema,
  }),
  z.object({ type: z.literal("ack"), seq: countSchema }),
  z.object({
    type: z.literal("rejected"),
    seq: z.int().positive(),
    /** `invalid_command`, `not_running`, `rate_limited`, or a code of the game. */
    reason: z.string().regex(/^[a-z][a-z\d]*(?:_[a-z\d]+)*$/),
  }),
  z.object({
    type: z.literal("resync"),
    ack: countSchema,
    serverSeq: countSchema,
    view: viewSchema,
  }),
  offerSchema.extend({ type: z.literal("continue_offered") }),
  z.object({ type: z.literal("continued"), number: z.int().positive() }),
  z.object({
    type: z.literal("ended"),
    outcome: z.enum(["completed", "defeated", "abandoned"]),
    score: countSchema,
    performance: countSchema.max(1000),
  }),
  z.object({ type: z.literal("error"), code: z.enum(["continue_expired", "continue_invalid"]) }),
  z.object({ type: z.literal("pong") }),
  z.object({ type: z.literal("bye"), reason: z.string().refine(isByeReason) }),
]);

export type ServerMessage = z.infer<typeof serverMessageSchema>;
export type ContinueOffer = z.infer<typeof offerSchema>;

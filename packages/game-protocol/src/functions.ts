import { z } from "zod";

import type { Capability } from "./capabilities.ts";
import { emptySchema } from "./messages.ts";
import { savedDocumentSchema, saveSchema } from "./saved-document.ts";

// What a game can ask of the page, and what the page tells a game.
// See specs/006-game-integration/contracts/game-protocol-methods.md.

const countSchema = z.int().nonnegative();
const opaqueSchema = z.unknown().refine((value) => value !== undefined, "Must have a value");

const purchaseResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("completed") }),
  z.object({
    status: z.literal("declined"),
    reason: z
      .enum([
        "cancelled",
        "expired",
        "insufficient_balance",
        "not_available",
        "purchase_in_progress",
        "sign_in_required",
        "unavailable",
      ])
      // A newer platform may give a reason that this version does not know. It is still declined.
      .catch("unavailable"),
  }),
]);

const saveResultSchema = z.discriminatedUnion("saved", [
  z.object({ saved: z.literal(true), revision: countSchema, savedAt: z.iso.datetime() }),
  z.object({
    saved: z.literal(false),
    code: z.literal("storage_conflict"),
    current: savedDocumentSchema,
  }),
]);

const gameProgressSchema = z.object({
  quests: z.array(
    z.object({
      /** A complete sentence. */
      text: z.string(),
      progress: countSchema,
      target: countSchema,
      completed: z.boolean(),
    }),
  ),
  achievements: z.array(
    z.object({
      title: z.string(),
      description: z.string(),
      tier: z.enum(["none", "bronze", "silver", "gold"]),
      progress: countSchema,
      /** The threshold of the next tier, or null after gold. */
      target: countSchema.nullable(),
      completed: z.boolean(),
    }),
  ),
});

const methods = {
  "diagnostics.ping": { capability: "diagnostics", payload: emptySchema, result: emptySchema },
  "play.ready": {
    capability: "play",
    payload: z.object({ clientVersion: z.string().regex(/^\d+\.\d+\.\d+$/) }),
    result: emptySchema,
  },
  "play.command": {
    capability: "play",
    payload: z.object({ seq: z.int().positive(), command: opaqueSchema }),
    result: emptySchema,
  },
  "play.exit": { capability: "play", payload: emptySchema, result: emptySchema },
  "purchase.request": {
    capability: "purchases",
    payload: z.object({ kind: z.enum(["continue", "extra_attempt"]) }),
    result: purchaseResultSchema,
  },
  "storage.load": { capability: "storage", payload: emptySchema, result: savedDocumentSchema },
  "storage.save": { capability: "storage", payload: saveSchema, result: saveResultSchema },
  "progress.list": { capability: "progress", payload: emptySchema, result: gameProgressSchema },
} as const satisfies Record<
  string,
  { capability: Capability; payload: z.ZodType; result: z.ZodType }
>;

const events = {
  "play.started": {
    capability: "play",
    payload: z.object({
      mode: z.enum(["paid", "demo"]),
      /** Whether the session was already running. */
      resumed: z.boolean(),
      remainingMs: countSchema,
    }),
  },
  "play.state": {
    capability: "play",
    /** Only the game understands the view. */
    payload: z.object({ lastSeq: countSchema, view: opaqueSchema }),
  },
  "play.command_handled": {
    capability: "play",
    payload: z.object({
      lastSeq: countSchema,
      /** Why the command had no effect: `invalid_command`, `not_running`, `rate_limited` or a code of the game. */
      refused: z.string().min(1).nullable(),
    }),
  },
  "play.paused": {
    capability: "play",
    payload: z.object({ reason: z.literal("connection"), remainingMs: countSchema }),
  },
  "play.resumed": { capability: "play", payload: emptySchema },
  "play.continue_offered": {
    capability: "play",
    payload: z.object({ remainingMs: countSchema, continuesLeft: z.int().positive() }),
  },
  "play.ended": {
    capability: "play",
    payload: z.object({
      outcome: z.enum(["completed", "defeated", "abandoned", "failed"]),
      score: countSchema.nullable(),
      performance: countSchema.max(1000).nullable(),
    }),
  },
  "progress.updated": { capability: "progress", payload: gameProgressSchema },
  "preferences.changed": {
    capability: "preferences",
    payload: z.object({
      /** A BCP 47 tag. */
      locale: z.string().min(2),
      theme: z.enum(["light", "dark"]),
      sound: z.boolean(),
      reducedMotion: z.boolean(),
    }),
  },
} as const satisfies Record<string, { capability: Capability; payload: z.ZodType }>;

export type MethodName = keyof typeof methods;
export type EventName = keyof typeof events;
export type MethodPayloads = {
  readonly [M in MethodName]: z.output<(typeof methods)[M]["payload"]>;
};
export type MethodResults = { readonly [M in MethodName]: z.output<(typeof methods)[M]["result"]> };
export type EventPayloads = { readonly [E in EventName]: z.output<(typeof events)[E]["payload"]> };

/** Everything that a game can call after the handshake, with the capability that it needs. */
export const METHODS: {
  readonly [M in MethodName]: {
    readonly capability: Capability;
    readonly payload: z.ZodType<MethodPayloads[M]>;
    readonly result: z.ZodType<MethodResults[M]>;
  };
} = methods;

/** What the page tells a game that has the capability. */
export const EVENTS: {
  readonly [E in EventName]: {
    readonly capability: Capability;
    readonly payload: z.ZodType<EventPayloads[E]>;
  };
} = events;

export function isMethodName(name: string): name is MethodName {
  return Object.hasOwn(METHODS, name);
}

export function isEventName(name: string): name is EventName {
  return Object.hasOwn(EVENTS, name);
}

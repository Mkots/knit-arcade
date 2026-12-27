import { rejectionSchema, resultSchema } from "@knit-arcade/game-module";
import { z } from "zod";

const session = z.string().min(1);
const seq = z.int().positive();
/** The view as JSON. It becomes text once, in the worker, and nothing on its way reads it. */
const view = z.string();
const result = resultSchema.extend({ durationMs: z.int().nonnegative() });

/** What the server process sends to the worker of a game. */
export const toWorkerSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("alive?") }),
  z.object({ type: z.literal("create"), session, seed: z.string() }),
  z.object({ type: z.literal("command"), session, seq, body: z.unknown() }),
  /** Game time stands still, and goes on. */
  z.object({ type: z.literal("pause"), session }),
  z.object({ type: z.literal("run"), session }),
  z.object({ type: z.literal("continue"), session }),
  /** Ends a game that still runs. If its rules have already ended it, this has no effect. */
  z.object({ type: z.literal("finish"), session }),
  z.object({ type: z.literal("drop"), session }),
]);

/** What the worker sends back. Everything about one session keeps its order. */
export const fromWorkerSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready"), version: z.string() }),
  z.object({ type: z.literal("alive") }),
  z.object({ type: z.literal("created"), session, view }),
  z.object({ type: z.literal("applied"), session, seq, view: view.optional() }),
  z.object({ type: z.literal("rejected"), session, seq, reason: rejectionSchema }),
  z.object({ type: z.literal("view"), session, view }),
  z.object({ type: z.literal("completed"), session, result }),
  /** With the result, because the session ends with it unless a continue is applied. */
  z.object({ type: z.literal("defeated"), session, continueAllowed: z.boolean(), result }),
  z.object({ type: z.literal("finished"), session, result }),
  /** `problem` never contains anything of the game, only the kind and the place of the error. */
  z.object({ type: z.literal("session_failed"), session, problem: z.string() }),
]);

export type ToWorker = z.infer<typeof toWorkerSchema>;
export type FromWorker = z.infer<typeof fromWorkerSchema>;
/** A message about one session. */
export type SessionNews = Extract<FromWorker, { session: string }>;
export type FinalResult = z.infer<typeof result>;

import { measureJson, type MethodPayloads } from "@knit-arcade/game-protocol";
import { MAX_COMMAND_BYTES, MAX_COMMANDS_PER_SECOND } from "@knit-arcade/play-protocol";

import { type Refusal, refuse } from "./services.ts";

/** Without a saved document, which has a limit of its own. */
const MAX_MESSAGE_BYTES = 65_536;
const WINDOW_MS = 1000;

// [impl:game-integration/fr-006#1]
export function checkMessageSize(data: unknown): Refusal | undefined {
  const size = measureJson(withoutDocument(data));
  if (size === undefined) return refuse("invalid_message", "The message is not JSON");
  if (size <= MAX_MESSAGE_BYTES) return undefined;
  return refuse("message_too_large", `A message has at most ${MAX_MESSAGE_BYTES} bytes`);
}

function withoutDocument(data: unknown): unknown {
  if (!isObject(data) || !isObject(data["payload"])) return data;
  if (data["method"] !== "storage.save" || !isObject(data["payload"]["document"])) return data;
  return { ...data, payload: { ...data["payload"], document: {} } };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

type CommandDecision = Refusal | "repeated" | "accepted";

/** Decides which commands of one loaded game are passed on. */
interface CommandGate {
  readonly decide: (command: MethodPayloads["play.command"], isPlaying: boolean) => CommandDecision;
  /** The game was loaded again, and starts with its first number. */
  readonly restart: () => void;
}

export function createCommandGate(now: () => number): CommandGate {
  let lastSeq = 0;
  /** The instants of the last accepted commands, oldest first. */
  let accepted: number[] = [];

  return {
    decide: ({ seq, command }, isPlaying) => {
      const size = measureJson(command);
      if (size === undefined) return refuse("invalid_message", "The command is not JSON");
      if (size > MAX_COMMAND_BYTES) {
        return refuse("message_too_large", `A command has at most ${MAX_COMMAND_BYTES} bytes`);
      }
      if (!isPlaying) return refuse("not_playing", "No game session takes commands now");
      if (seq <= lastSeq) return "repeated";

      const instant = now();
      accepted = accepted.filter((earlier) => instant - earlier < WINDOW_MS);
      const [oldest] = accepted;
      if (oldest !== undefined && accepted.length >= MAX_COMMANDS_PER_SECOND) {
        const retryAfterMs = Math.ceil(oldest + WINDOW_MS - instant);
        return refuse("rate_limited", "Too many commands within one second", retryAfterMs);
      }
      lastSeq = seq;
      accepted.push(instant);
      return "accepted";
    },
    restart: () => {
      lastSeq = 0;
    },
  };
}

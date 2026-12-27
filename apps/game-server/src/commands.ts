import type { CommandRate } from "./message-limits.ts";

export interface Command {
  readonly seq: number;
  readonly body: unknown;
  readonly isTooLarge: boolean;
  readonly arrivedAt: number;
}

type Decision =
  /** The number was handled before. */
  | { readonly kind: "repeated" }
  /** A number is missing. */
  | { readonly kind: "gap" }
  /** The command has no effect, and its number is handled. */
  | {
      readonly kind: "refused";
      readonly reason: "rate_limited" | "invalid_command" | "not_running";
    }
  | { readonly kind: "apply" };

interface Handled {
  readonly lastHandled: number;
  readonly isRunning: boolean;
  readonly rate: CommandRate;
}

/** Decides about the next command of a session, so that each number is applied at most once and in its order. */
// [impl:game-server/fr-007#1]
export function decide(command: Command, { lastHandled, isRunning, rate }: Handled): Decision {
  if (command.seq <= lastHandled) return { kind: "repeated" };
  if (command.seq > lastHandled + 1) return { kind: "gap" };
  if (!rate.take(command.arrivedAt)) return { kind: "refused", reason: "rate_limited" };
  if (command.isTooLarge) return { kind: "refused", reason: "invalid_command" };
  if (!isRunning) return { kind: "refused", reason: "not_running" };
  return { kind: "apply" };
}

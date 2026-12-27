import type { MemoryGridView } from "./messages.ts";

/** The complete state of one attempt. It never leaves the Game Server. */
export interface Attempt {
  /** The motif of each card. Index 0 is card 1. */
  readonly deck: readonly number[];
  readonly found: readonly number[];
  /** Up to two cards. Two have different motifs, and the next selection closes them. */
  readonly open: readonly number[];
  readonly mismatches: number;
  readonly continues: number;
  readonly elapsedSeconds: number;
  readonly lastTurn: MemoryGridView["lastTurn"];
  readonly phase: "playing" | "completed" | "defeated_by_mismatches" | "defeated_by_time";
}

/** A new attempt with these cards. Only `create` and tests choose them. */
export function startAttempt(deck: readonly number[]): Attempt {
  return {
    deck,
    found: [],
    open: [],
    mismatches: 0,
    continues: 0,
    elapsedSeconds: 0,
    lastTurn: null,
    phase: "playing",
  };
}

export function countPairs({ found }: Pick<Attempt, "found">): number {
  return found.length / 2;
}

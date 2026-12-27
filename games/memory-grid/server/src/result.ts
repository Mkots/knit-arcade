import type { GameResult, GameStatus } from "@knit-arcade/game-module";

import { type Attempt, countPairs } from "./attempt.ts";
import { calculateScore } from "./score.ts";

/** Whether the attempt goes on. The Game Server adds `abandoned` for every other end. */
export function statusOf({ phase }: Attempt): GameStatus {
  switch (phase) {
    case "playing":
      return { kind: "running" };
    case "completed":
      return { kind: "completed" };
    case "defeated_by_mismatches":
      return { kind: "defeated", continueAllowed: true };
    case "defeated_by_time":
      return { kind: "defeated", continueAllowed: false };
  }
}

/** Exists at every moment, because a player can leave at any time. */
// [impl:memory-grid/fr-009#1]
export function resultOf(attempt: Attempt): GameResult {
  const score = calculateScore(attempt);
  return {
    score,
    performance: score,
    metrics: {
      pairs: countPairs(attempt),
      mismatches: attempt.mismatches,
      playSeconds: attempt.elapsedSeconds,
    },
  };
}

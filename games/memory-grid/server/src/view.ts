import { type Attempt, countPairs } from "./attempt.ts";
import { allowanceOf } from "./limits.ts";
import { type CardView, type MemoryGridView, PLAY_SECONDS } from "./messages.ts";
import { calculateScore } from "./score.ts";

/** What the player may know. It is built from nothing, so that no part of the attempt gets into it by accident. */
// [impl:memory-grid/fr-004#1]
export function showAttempt(attempt: Attempt): MemoryGridView {
  const { deck, found, open, mismatches, elapsedSeconds, lastTurn } = attempt;
  return {
    cards: deck.map((motif, index): CardView => {
      if (found.includes(index + 1)) return { state: "found", motif };
      if (open.includes(index + 1)) return { state: "open", motif };
      return { state: "closed" };
    }),
    pairs: countPairs(attempt),
    mismatches,
    allowance: allowanceOf(attempt),
    remainingSeconds: PLAY_SECONDS - elapsedSeconds,
    score: calculateScore(attempt),
    lastTurn,
  };
}

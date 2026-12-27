import type { Attempt } from "./attempt.ts";

/** Raises the allowance and nothing else. Also the two open cards stay until the next selection. */
// [impl:memory-grid/fr-007#1]
export function applyContinue(attempt: Attempt): Attempt {
  if (attempt.phase !== "defeated_by_mismatches") return attempt;
  return { ...attempt, continues: attempt.continues + 1, phase: "playing" };
}

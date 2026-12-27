import { type Attempt, countPairs } from "./attempt.ts";
import { PAIRS } from "./messages.ts";

const PAIR_POINTS = 50;
const SPARED_MISMATCH_POINTS = 60;
/** Fixed, so an allowance from a continue adds nothing. */
const MISMATCHES_WITH_BONUS = 10;

// [impl:memory-grid/fr-008#1]
export function calculateScore(attempt: Pick<Attempt, "found" | "mismatches">): number {
  const pairs = countPairs(attempt);
  const spared = pairs === PAIRS ? Math.max(0, MISMATCHES_WITH_BONUS - attempt.mismatches) : 0;
  return PAIR_POINTS * pairs + SPARED_MISMATCH_POINTS * spared;
}

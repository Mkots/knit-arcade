import type { Attempt } from "./attempt.ts";

const FIRST_ALLOWANCE = 10;
const CONTINUE_ALLOWANCE = 3;

/** The number of mismatches that ends the attempt. */
export function allowanceOf({ continues }: Pick<Attempt, "continues">): number {
  return FIRST_ALLOWANCE + CONTINUE_ALLOWANCE * continues;
}

/** Ends the attempt with the mismatch that uses up the allowance. */
// [impl:memory-grid/fr-005#1]
export function applyLimit(attempt: Attempt): Attempt {
  if (attempt.mismatches < allowanceOf(attempt)) return attempt;
  return { ...attempt, phase: "defeated_by_mismatches" };
}

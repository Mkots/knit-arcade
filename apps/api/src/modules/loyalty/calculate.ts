import type { LoyaltyCause } from "@knit-arcade/contracts";

/** Factors are integers in permille, so 1000 changes nothing. */
export const PLAIN_PERMILLE = 1000;
/** What an active day is worth before its factor. */
export const ACTIVE_DAY_BASE = 50;

interface Factors {
  readonly multiplier: number;
  readonly booster: number;
}

/** Rounds down once, after everything was multiplied. */
// [impl:loyalty/fr-001#1]
export function calculateStitches(base: number, { multiplier, booster }: Factors): number {
  return Math.floor((base * multiplier * booster) / (PLAIN_PERMILLE * PLAIN_PERMILLE));
}

/** The season multiplier counts for every cause here, and the booster only for the spend. Nothing else asks this module. */
// [impl:loyalty/fr-010#1]
export function takesBooster(cause: LoyaltyCause): boolean {
  return cause === "session";
}

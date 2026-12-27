export const BASE_MULTIPLIER = 1000;
const PERMILLE_PER_LEVEL = 10;
/** Higher levels give no more. */
const LAST_LEVEL = 51;

/** What the level at the end of a season is worth in the next one, in permille. */
// [impl:seasons/fr-011#1]
export function multiplierOfLevel(level: number): number {
  return BASE_MULTIPLIER + PERMILLE_PER_LEVEL * (Math.min(level, LAST_LEVEL) - 1);
}

export const MAX_MULTIPLIER = multiplierOfLevel(LAST_LEVEL);

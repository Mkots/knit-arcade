import { TOP_LEVEL } from "@knit-arcade/contracts";

/** The XP of a season at which a level begins. */
export const xpForLevel = (level: number): number =>
  200 * (level - 1) + 25 * (level - 1) * (level - 2);

const THRESHOLDS = Array.from({ length: TOP_LEVEL }, (_, index) => xpForLevel(index + 1));

/** The level that follows from the XP of a season. XP above the last level change nothing. */
// [impl:progression/fr-008#1]
export const levelForXp = (xp: number): number =>
  Math.max(1, THRESHOLDS.findLastIndex((threshold) => xp >= threshold) + 1);

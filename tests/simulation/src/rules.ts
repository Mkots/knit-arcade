import {
  beadsFor,
  BELOW_BEADS,
  boostXp,
  type Bundle,
  bundleOfLevel,
  bundleOfTier,
  calculateStitches,
  FILLS_UP_TO,
  levelForXp,
  payout,
  priceOfDay,
  QUEST_STITCHES,
  rewardOfDay,
  spend,
  xpForLevel,
} from "@knit-arcade/api/rules";

/** The rules that a run can change to see what follows. All others are used where they are needed. */
export interface Rules {
  readonly payout: typeof payout;
  readonly spend: typeof spend;
  /** The stitches of a session, and of nothing else. */
  readonly stitchesOfSpend: typeof calculateStitches;
  readonly xpOfSpend: typeof boostXp;
  readonly levelForXp: typeof levelForXp;
  readonly xpForLevel: typeof xpForLevel;
  readonly bundleOfLevel: (itemId: string | undefined) => Bundle;
  readonly stitchesOfQuest: (difficulty: keyof typeof QUEST_STITCHES) => number;
  readonly rewardOfDay: typeof rewardOfDay;
  readonly priceOfDay: typeof priceOfDay;
  readonly bundleOfTier: typeof bundleOfTier;
  readonly beadsFor: typeof beadsFor;
  readonly refill: { readonly below: number; readonly upTo: number };
  /** The mean performance of all players compared with that of their profile. It is a number of the players and not of the platform. */
  readonly skill: number;
}

/** What the platform does today. */
// [impl:platform-quality/fr-018#1]
export const PLATFORM_RULES: Rules = {
  payout,
  spend,
  stitchesOfSpend: calculateStitches,
  xpOfSpend: boostXp,
  levelForXp,
  xpForLevel,
  bundleOfLevel,
  stitchesOfQuest: (difficulty) => QUEST_STITCHES[difficulty],
  rewardOfDay,
  priceOfDay,
  bundleOfTier,
  beadsFor,
  refill: { below: BELOW_BEADS, upTo: FILLS_UP_TO },
  skill: 1,
};

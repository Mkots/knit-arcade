/**
 * The rules of the economy that need no database, for the simulation of the economy. This file only names them, and every number stays in the
 * module that owns it.
 */
export { createFirstSet } from "./modules/achievements/first-set.ts";
export {
  type AchievementRule,
  advance,
  bundleOfTier,
  type Cause,
  MAX_IN_SEASON,
  TIER_REWARDS,
} from "./modules/achievements/rules.ts";
export { chooseTrio } from "./modules/daily-quests/choice.ts";
export { HISTORY_DAYS } from "./modules/daily-quests/quest-day.ts";
export {
  type Goal,
  measureProgress,
  type PlayedSession,
  QUEST_STITCHES,
} from "./modules/daily-quests/rules.ts";
export {
  BOOSTER_PERMILLE,
  type Bundle,
  type Interval,
  nextBooster,
  numberOfDay,
  PLAIN_PERMILLE,
  priceOfDay,
  rewardOfDay,
} from "./modules/daily-rewards/rules.ts";
export { beadsFor, DAILY_LIMIT, largestAmount } from "./modules/exchange/rules.ts";
export { MAX_CONTINUES, payout, spend } from "./modules/game-sessions/rules.ts";
export { ACTIVE_DAY_BASE, calculateStitches } from "./modules/loyalty/calculate.ts";
export { DEFAULT_TRACK } from "./modules/progression/default-track.ts";
export { bundleOfLevel } from "./modules/progression/level-rewards.ts";
export { levelForXp, xpForLevel } from "./modules/progression/levels.ts";
export { boostXp, XP_AMOUNTS } from "./modules/progression/xp-amounts.ts";
export { boundsOf, seasonAfter, seasonOf } from "./modules/seasons/calendar.ts";
export { multiplierOfLevel } from "./modules/seasons/multiplier-of-level.ts";
export { ITEM_COMPENSATION, ITEM_PRICES } from "./modules/shop/prices.ts";
export { dividePool } from "./modules/tournaments/prizes.ts";
export { type Attempt, type Entrant, rankEntrants } from "./modules/tournaments/ranking.ts";
export { EMAIL_BONUS } from "./modules/wallet/email-bonus.ts";
export { STARTING_BEADS } from "./modules/wallet/participant.ts";
export { BELOW_BEADS, FILLS_UP_TO } from "./modules/wallet/refill.ts";
export { toDay } from "./utc-day.ts";

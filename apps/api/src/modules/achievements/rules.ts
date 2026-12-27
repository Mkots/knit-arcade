import {
  ACHIEVEMENT_TIERS,
  type AchievementMetric,
  type AchievementTier,
} from "@knit-arcade/contracts";

import { toDay } from "../../utc-day.ts";
import type { Bundle } from "../daily-rewards/index.ts";
import { XP_AMOUNTS } from "../progression/index.ts";
import { seasonOf } from "../seasons/index.ts";

// Pure rules without the database, so that a simulation can use them as well.

/** At the same time. */
export const MAX_PERMANENT = 30;
/** Seasonal and time-limited achievements together, for each season. */
export const MAX_IN_SEASON = 6;

type Period =
  | { readonly kind: "permanent" }
  | { readonly kind: "season" }
  /** The end is excluded. */
  | { readonly kind: "window"; readonly startsAt: Date; readonly endsAt: Date };

/** The part of a definition that decides what counts. */
export interface AchievementRule {
  readonly id: string;
  readonly metric: AchievementMetric;
  readonly gameId: string | null;
  readonly minimumPerformance: number | null;
  readonly period: Period;
  readonly thresholds: Readonly<Record<AchievementTier, number>>;
  /** The instant of the first acceptance. */
  readonly countsFrom: Date;
  readonly withdrawnAt: Date | null;
}

interface CauseTimes {
  /** Decides about the period: the charge of a session, the last moment of a tournament, or the cause of the XP of a level. */
  readonly occurredAt: Date;
  /** When it was settled, finalized or awarded. */
  readonly recordedAt: Date;
}

/** One event that can bring a player forward. */
export type Cause = CauseTimes &
  (
    | { readonly kind: "session"; readonly gameId: string; readonly performance: number }
    | { readonly kind: "tournament"; readonly place: number }
    | { readonly kind: "level"; readonly level: number }
  );

/** What a player has already. */
export interface ProgressOfPlayer {
  readonly valueOf: (achievementId: string, periodKey: string) => number;
  readonly hasMark: (achievementId: string, periodKey: string, mark: string) => boolean;
}

export interface Advance {
  readonly achievementId: string;
  readonly periodKey: string;
  readonly value: number;
  /** What must not count a second time. */
  readonly mark: string | null;
  /** The tiers that are reached now and were not before, the lowest first. */
  readonly tiers: readonly AchievementTier[];
}

type Contribution =
  | { readonly add: 1 }
  | { readonly atLeast: number }
  /** The value is the number of different marks. */
  | { readonly mark: string };

/** The key of the period that contains an instant, or nothing if the achievement does not count then. */
// [impl:achievements/fr-004#1]
export function periodOf(
  { period }: Pick<AchievementRule, "period">,
  instant: Date,
): string | undefined {
  if (period.kind === "permanent") return "permanent";
  if (period.kind === "season") return seasonOf(instant);
  return instant >= period.startsAt && instant < period.endsAt ? "window" : undefined;
}

/** What a cause is worth for an achievement, whatever its period. */
// [impl:achievements/fr-002#1]
function contribution(
  { metric, gameId, minimumPerformance }: AchievementRule,
  cause: Cause,
): Contribution | undefined {
  if (cause.kind === "level") {
    return metric === "level_reached" ? { atLeast: cause.level } : undefined;
  }
  if (cause.kind === "tournament") {
    const counts =
      metric === "tournaments_entered" || (metric === "tournaments_won" && cause.place === 1);
    return counts ? { add: 1 } : undefined;
  }
  if (gameId !== null && gameId !== cause.gameId) return undefined;
  switch (metric) {
    case "settled_sessions":
      return { add: 1 };
    case "best_performance":
      return { atLeast: cause.performance };
    case "distinct_games":
      return cause.performance >= (minimumPerformance ?? 0) ? { mark: cause.gameId } : undefined;
    case "active_days":
      return { mark: toDay(cause.occurredAt) };
    case "level_reached":
    case "tournaments_entered":
    case "tournaments_won":
      return undefined;
  }
}

/** Whether an achievement was in force for a cause. */
// [impl:achievements/fr-008#1]
function wasInForce(
  { countsFrom, withdrawnAt }: AchievementRule,
  { occurredAt, recordedAt }: Cause,
): boolean {
  return occurredAt >= countsFrom && (withdrawnAt === null || recordedAt < withdrawnAt);
}

/** The new values and tiers that follow from one cause. Nothing that a player reached is ever taken away. */
export function advance(
  progress: ProgressOfPlayer,
  rules: readonly AchievementRule[],
  cause: Cause,
): Advance[] {
  return rules.flatMap((rule) => {
    // [impl:achievements/fr-005#1]
    const periodKey = periodOf(rule, cause.occurredAt);
    const worth = contribution(rule, cause);
    if (periodKey === undefined || worth === undefined || !wasInForce(rule, cause)) return [];
    const mark = "mark" in worth ? worth.mark : null;
    if (mark !== null && progress.hasMark(rule.id, periodKey, mark)) return [];
    const before = progress.valueOf(rule.id, periodKey);
    const value = "atLeast" in worth ? Math.max(before, worth.atLeast) : before + 1;
    if (value === before) return [];
    const tiers = tiersBetween(rule.thresholds, before, value);
    return [{ achievementId: rule.id, periodKey, value, mark, tiers }];
  });
}

// [impl:achievements/fr-001#1]
const tiersBetween = (
  thresholds: AchievementRule["thresholds"],
  before: number,
  value: number,
): AchievementTier[] =>
  ACHIEVEMENT_TIERS.filter((tier) => before < thresholds[tier] && value >= thresholds[tier]);

interface TierReward {
  readonly stitches: number;
  readonly loyaltyBoosters: number;
  readonly xp: number;
}

/** What a tier pays, the same for every achievement. */
// [impl:achievements/fr-007#1]
export const TIER_REWARDS: Readonly<Record<AchievementTier, TierReward>> = {
  bronze: { stitches: 100, loyaltyBoosters: 0, xp: XP_AMOUNTS.achievementTier.bronze },
  silver: { stitches: 300, loyaltyBoosters: 0, xp: XP_AMOUNTS.achievementTier.silver },
  gold: { stitches: 1000, loyaltyBoosters: 1, xp: XP_AMOUNTS.achievementTier.gold },
};

export function bundleOfTier(tier: AchievementTier): Bundle {
  const { stitches, loyaltyBoosters } = TIER_REWARDS[tier];
  return {
    beads: 0,
    stitches,
    boosters: Array.from({ length: loyaltyBoosters }, () => "loyalty" as const),
    items: [],
  };
}

import { type AchievementRule, advance, type Cause, periodOf } from "./rules.ts";

/** A permanent achievement for the number of sessions, with the changes that a test needs. */
export function describeRule(change: Partial<AchievementRule> = {}): AchievementRule {
  return {
    id: "one",
    metric: "settled_sessions",
    gameId: null,
    minimumPerformance: null,
    period: { kind: "permanent" },
    thresholds: { bronze: 10, silver: 100, gold: 500 },
    countsFrom: new Date(0),
    withdrawnAt: null,
    ...change,
  };
}

const keyOf = (...parts: readonly string[]): string => parts.join(" ");

/** The progress of one player without a database. */
export function createMemory(rules: readonly AchievementRule[]) {
  const values = new Map<string, number>();
  const marks = new Set<string>();
  const tiers: string[] = [];
  return {
    process: (cause: Cause): void => {
      const progress = {
        valueOf: (id: string, period: string) => values.get(keyOf(id, period)) ?? 0,
        hasMark: (id: string, period: string, mark: string) => marks.has(keyOf(id, period, mark)),
      };
      for (const each of advance(progress, rules, cause)) {
        const place = keyOf(each.achievementId, each.periodKey);
        values.set(place, each.value);
        if (each.mark !== null) marks.add(keyOf(place, each.mark));
        tiers.push(...each.tiers.map((tier) => keyOf(place, tier)));
      }
    },
    /** By achievement and period. */
    progress: () =>
      Object.fromEntries([...values].toSorted(([one], [other]) => (one < other ? -1 : 1))),
    values: () => [...values.values()],
    /** In the order in which they were unlocked. */
    tiers: () => tiers,
    valueAt: (rule: AchievementRule, instant: Date): number =>
      values.get(keyOf(rule.id, periodOf(rule, instant) ?? "")) ?? 0,
  };
}

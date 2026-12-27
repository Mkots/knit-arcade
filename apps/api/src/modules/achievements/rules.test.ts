import { achievementMetricSchema } from "@knit-arcade/contracts";
import { describe, expect, it } from "vitest";

import { advance, type AchievementRule, type Cause } from "./rules.ts";
import { createMemory, describeRule } from "./test-support.ts";

const at = (instant: string) => {
  const occurredAt = new Date(instant);
  return { occurredAt, recordedAt: new Date(occurredAt.getTime() + 60_000) };
};
const session = (instant: string, gameId: string, performance: number): Cause => ({
  kind: "session",
  gameId,
  performance,
  ...at(instant),
});
const tournament = (instant: string, place: number): Cause => ({
  kind: "tournament",
  place,
  ...at(instant),
});
const level = (instant: string, reached: number): Cause => ({
  kind: "level",
  level: reached,
  ...at(instant),
});

/** What a player did in some days of January. */
const HISTORY: readonly Cause[] = [
  session("2027-01-04T10:00:00Z", "meteor-rush", 420),
  session("2027-01-04T23:59:59Z", "dungeon-run", 800),
  session("2027-01-05T00:00:00Z", "meteor-rush", 599),
  level("2027-01-05T00:00:00Z", 2),
  level("2027-01-05T00:00:00Z", 3),
  session("2027-01-07T12:00:00Z", "memory-grid", 600),
  tournament("2027-01-08T19:59:59Z", 1),
  tournament("2027-01-09T19:59:59Z", 2),
  level("2027-01-09T19:59:59Z", 7),
  level("2027-01-09T19:59:59Z", 6),
];

/** The value after the whole history. */
function measure(change: Partial<AchievementRule>): number {
  const memory = createMemory([describeRule(change)]);
  for (const cause of HISTORY) memory.process(cause);
  return memory.values()[0] ?? 0;
}

// [test:achievements/fr-001#1]
it("The thresholds are reached exactly, and one less is not enough", () => {
  const rule = describeRule({ thresholds: { bronze: 400, silver: 600, gold: 800 } });
  const tiersFor = (performance: number, before = 0) =>
    advance(
      { valueOf: () => before, hasMark: () => false },
      [{ ...rule, metric: "best_performance" }],
      session("2027-01-04T10:00:00Z", "meteor-rush", performance),
    ).flatMap(({ tiers }) => tiers);
  expect(tiersFor(399)).toEqual([]);
  expect(tiersFor(400)).toEqual(["bronze"]);
  expect(tiersFor(599)).toEqual(["bronze"]);
  expect(tiersFor(600, 400)).toEqual(["silver"]);
  expect(tiersFor(799, 600)).toEqual([]);
  expect(tiersFor(800, 799)).toEqual(["gold"]);
  expect(tiersFor(1000)).toEqual(["bronze", "silver", "gold"]);
  expect(tiersFor(1000, 800)).toEqual([]);
});

// [test:achievements/fr-002#1]
it("Each of the seven values follows from sessions, levels and tournaments", () => {
  const values = achievementMetricSchema.options.map((metric) => [metric, measure({ metric })]);
  expect(Object.fromEntries(values)).toEqual({
    settled_sessions: 4,
    best_performance: 800,
    distinct_games: 3,
    active_days: 3,
    tournaments_entered: 2,
    tournaments_won: 1,
    level_reached: 7,
  });
});

describe("The optional limit", () => {
  it("lets only one game count", () => {
    expect(measure({ metric: "settled_sessions", gameId: "meteor-rush" })).toBe(2);
    expect(measure({ metric: "best_performance", gameId: "meteor-rush" })).toBe(599);
  });

  it("lets only sessions with the minimum performance count, and exactly this one is enough", () => {
    expect(measure({ metric: "distinct_games", minimumPerformance: 600 })).toBe(2);
  });

  it("lets a game count after a session below the minimum", () => {
    const memory = createMemory([
      describeRule({ metric: "distinct_games", minimumPerformance: 600 }),
    ]);
    memory.process(session("2027-01-04T10:00:00Z", "meteor-rush", 599));
    memory.process(session("2027-01-04T11:00:00Z", "meteor-rush", 600));
    memory.process(session("2027-01-04T12:00:00Z", "meteor-rush", 900));
    expect(memory.values()).toEqual([1]);
  });
});

it("Each tier is unlocked once, from the lowest to the highest", () => {
  const memory = createMemory([describeRule({ thresholds: { bronze: 1, silver: 2, gold: 4 } })]);
  for (const cause of HISTORY) memory.process(cause);
  expect(memory.tiers()).toEqual([
    "one permanent bronze",
    "one permanent silver",
    "one permanent gold",
  ]);
});

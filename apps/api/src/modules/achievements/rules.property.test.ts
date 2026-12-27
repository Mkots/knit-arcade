import { ACHIEVEMENT_TIERS } from "@knit-arcade/contracts";
import { checkProperty, timeLimit } from "@knit-arcade/properties";
import * as fc from "fast-check";
import { expect, it } from "vitest";

import { type AchievementRule, type Cause, TIER_REWARDS } from "./rules.ts";
import { createMemory, describeRule } from "./test-support.ts";

const START = Date.UTC(2027, 0, 20);
const DAY_MS = 24 * 60 * 60 * 1000;
const SEASON = { kind: "season" } as const;
const small = { bronze: 1, silver: 3, gold: 6 };

/** Every metric and every kind of period, one that begins and one that is withdrawn in between. */
const RULES: readonly AchievementRule[] = [
  describeRule({ id: "sessions", thresholds: small }),
  describeRule({ id: "sessions of a game", gameId: "a", period: SEASON, thresholds: small }),
  describeRule({
    id: "performance",
    metric: "best_performance",
    thresholds: { bronze: 400, silver: 650, gold: 900 },
    period: {
      kind: "window",
      startsAt: new Date(START + 5 * DAY_MS),
      endsAt: new Date(START + 15 * DAY_MS),
    },
  }),
  describeRule({
    id: "games",
    metric: "distinct_games",
    minimumPerformance: 500,
    period: SEASON,
    thresholds: { bronze: 1, silver: 2, gold: 3 },
  }),
  describeRule({ id: "days", metric: "active_days", period: SEASON, thresholds: small }),
  describeRule({ id: "entered", metric: "tournaments_entered", thresholds: small }),
  describeRule({
    id: "won",
    metric: "tournaments_won",
    thresholds: small,
    countsFrom: new Date(START + 8 * DAY_MS),
  }),
  describeRule({
    id: "level",
    metric: "level_reached",
    period: SEASON,
    thresholds: { bronze: 5, silver: 15, gold: 30 },
    withdrawnAt: new Date(START + 12 * DAY_MS),
  }),
];

const instants = {
  occurredAt: fc.nat(20 * DAY_MS).map((after) => new Date(START + after)),
  recordedAt: fc.nat(22 * DAY_MS).map((after) => new Date(START + after)),
};
/** The rules never compare the two instants of a cause with each other, so they do not have to fit. */
const cause: fc.Arbitrary<Cause> = fc.oneof(
  fc.record({
    kind: fc.constant("session" as const),
    gameId: fc.constantFrom("a", "b", "c", "d"),
    performance: fc.nat(1000),
    ...instants,
  }),
  fc.record({
    kind: fc.constant("tournament" as const),
    place: fc.integer({ min: 1, max: 3 }),
    ...instants,
  }),
  fc.record({
    kind: fc.constant("level" as const),
    level: fc.integer({ min: 2, max: 60 }),
    ...instants,
  }),
);

/** Causes with the order in which they arrive, where a number can appear more than once. */
const series = fc.array(cause, { maxLength: 30 }).chain((causes) =>
  fc.record({
    causes: fc.constant(causes),
    arrivals: fc
      .array(fc.nat(Math.max(0, causes.length - 1)), { maxLength: 15 })
      .chain((repeated) => {
        const numbers = [...causes.keys(), ...(causes.length === 0 ? [] : repeated)];
        return fc.shuffledSubarray(numbers, {
          minLength: numbers.length,
          maxLength: numbers.length,
        });
      }),
  }),
);

/** The outbox has one entry for each cause, account and consumer, so a cause that comes again has no effect. */
function processAll(causes: readonly Cause[], arrivals: Iterable<number>) {
  const memory = createMemory(RULES);
  const consumed = new Set<number>();
  for (const number of arrivals) {
    const next = causes[number];
    if (next !== undefined && !consumed.has(number)) memory.process(next);
    consumed.add(number);
  }
  const tiers = memory.tiers().toSorted();
  let stitches = 0;
  for (const tier of ACHIEVEMENT_TIERS) {
    const { length } = tiers.filter((each) => each.endsWith(tier));
    stitches += length * TIER_REWARDS[tier].stitches;
  }
  return { progress: memory.progress(), tiers, stitches };
}

// [test:achievements/sc-001#1]
it(
  "Any order and repetition of causes gives the same result",
  { timeout: timeLimit(20_000) },
  async () => {
    let unlocked = 0;
    await checkProperty(
      "order of causes",
      { arbitrary: series, cases: 1000, instant: new Date(START) },
      ({ causes, arrivals }) => {
        const inOrder = [...causes.keys()].toSorted(
          (one, other) =>
            (causes[one]?.occurredAt.getTime() ?? 0) - (causes[other]?.occurredAt.getTime() ?? 0),
        );
        const expected = processAll(causes, inOrder);
        expect(processAll(causes, arrivals)).toEqual(expected);
        unlocked += expected.tiers.length;
        // Never twice, and never without the lower ones.
        expect(new Set(expected.tiers).size).toBe(expected.tiers.length);
        for (const tier of expected.tiers.filter((each) => each.endsWith("gold"))) {
          expect(expected.tiers).toContain(tier.replace("gold", "bronze"));
          expect(expected.tiers).toContain(tier.replace("gold", "silver"));
        }
      },
    );
    // Otherwise the comparison would say nothing.
    expect(unlocked).toBeGreaterThan(1000);
  },
);

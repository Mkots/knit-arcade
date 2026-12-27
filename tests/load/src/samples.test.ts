import { describe, expect, it } from "vitest";

import { MEASURES, type Measure, TIME_LIMITS } from "./limits.ts";
import {
  countCodes,
  findPercentile,
  judgeFailures,
  judgeTimes,
  type Sample,
  selectPhase,
} from "./samples.ts";

const answered = (measure: Measure, ms: number, at = 0): Sample => ({
  measure,
  at,
  ms,
  outcome: "answered",
});

/** 100 answers for each measure. The 95th and the 99th are exactly at their limits, and the last one is far above. */
const atLimits = (): Sample[] =>
  MEASURES.flatMap((measure) => {
    const { p95, p99 } = TIME_LIMITS[measure];
    const times = [
      ...Array.from({ length: 94 }, () => 1),
      p95,
      ...Array.from({ length: 4 }, () => p99),
    ];
    return [...times, p99 * 10].map((ms) => answered(measure, ms));
  });

// [test:platform-quality/fr-007#1]
describe("The report compares every response time with its limit and fails for a slow one", () => {
  it("when each time is exactly at its limit", () => {
    const judgements = judgeTimes(atLimits());
    expect(judgements).toHaveLength(10);
    expect(judgements.filter(({ met }) => !met)).toEqual([]);
    expect(judgements.map(({ value, limit }) => value - limit)).toEqual(Array(10).fill(0));
  });

  it.each(MEASURES)("when a %s is slow, and only this one", (measure) => {
    const { name, p95, p99 } = TIME_LIMITS[measure];
    const slow = Array.from({ length: 6 }, () => answered(measure, p95 + 1));
    const failed = judgeTimes([...atLimits(), ...slow]).filter(({ met }) => !met);
    expect(failed.map((judgement) => judgement.name)).toEqual([`${name}, 95th percentile`]);

    const slower = Array.from({ length: 2 }, () => answered(measure, p99 + 1));
    const names = judgeTimes([...atLimits(), ...slower]).filter(({ met }) => !met);
    expect(names.map((judgement) => judgement.name)).toContain(`${name}, 99th percentile`);
  });

  it("when nobody took a measure", () => {
    const samples = atLimits().filter(({ measure }) => measure !== "page");
    const refused: Sample = { measure: "page", at: 0, ms: 1, outcome: "refused" };
    const failed = judgeTimes([...samples, refused]).filter(({ met }) => !met);
    expect(failed).toEqual([
      { name: "rendered page, answers", unit: "answers", value: 0, limit: 1, met: false },
    ]);
  });
});

it("A percentile is one of the values", () => {
  expect(findPercentile([7], 95)).toBe(7);
  expect(findPercentile([1, 2, 3, 4], 50)).toBe(2);
  expect(findPercentile([1, 2, 3, 4], 51)).toBe(3);
  expect(() => findPercentile([], 95)).toThrow("There is no value");
});

it("A sample belongs to the phase of its planned instant", () => {
  const samples = [9, 10, 19, 20].map((at) => answered("data", 100, at));
  expect(selectPhase(samples, { from: 10, to: 20 }).map(({ at }) => at)).toEqual([10, 19]);
});

describe("Failures", () => {
  const good = Array.from({ length: 999 }, () => answered("command", 1));
  const failed: Sample = { measure: "command", at: 0, ms: 1, outcome: "failed", code: "timeout" };
  const refused: Sample = { ...failed, outcome: "refused", code: "insufficient_balance" };

  it("have to stay below one in a thousand", () => {
    expect(judgeFailures([...good, failed]).met).toBe(false);
    expect(judgeFailures([...good, answered("data", 1), failed]).met).toBe(true);
    expect(judgeFailures([]).met).toBe(false);
  });

  it("do not include what a rule refused", () => {
    const samples = [...good, refused, refused, { ...refused, code: "rate_limited" }];
    expect(judgeFailures(samples).value).toBe(0);
    expect(countCodes(samples, "refused")).toEqual({ insufficient_balance: 2, rate_limited: 1 });
    expect(countCodes(samples, "failed")).toEqual({});
  });
});

import { checkProperty } from "@knit-arcade/properties";
import { constantFrom, integer, record } from "fast-check";
import { describe, expect, it } from "vitest";

import { continuePrice, payout, secondsUntil, spend } from "./rules.ts";

describe("The payout", () => {
  // [test:game-sessions/fr-014#1]
  it.each([
    [10, [0, 9, 10, 10, 15]],
    [20, [0, 19, 20, 21, 30]],
    [50, [0, 49, 50, 54, 75]],
    [100, [0, 99, 100, 108, 150]],
  ])("of a stake of %i follows from the performance alone", (stake, expected) => {
    expect([0, 666, 667, 720, 1000].map((performance) => payout(stake, performance))).toEqual(
      expected,
    );
  });

  it("is whole, never negative, at most 1.5 times the stake, and rises with the performance", async () => {
    const arbitrary = record({
      stake: constantFrom(10, 20, 50, 100),
      performance: integer({ min: 0, max: 999 }),
    });
    await checkProperty("payout", { arbitrary }, ({ stake, performance }) => {
      const beads = payout(stake, performance);
      expect(Number.isInteger(beads)).toBe(true);
      expect(beads).toBeGreaterThanOrEqual(0);
      expect(beads).toBeLessThanOrEqual(stake * 1.5);
      expect(payout(stake, performance + 1)).toBeGreaterThanOrEqual(beads);
    });
  });
});

it("A continue costs half of the stake, and counts as spent once it is applied", () => {
  expect([10, 20, 50, 100].map(continuePrice)).toEqual([5, 10, 25, 50]);
  expect([0, 1, 2].map((applied) => spend(50, applied))).toEqual([50, 75, 100]);
});

it("Times that are over are 0, and never promise a second too much", () => {
  const now = new Date("2027-01-04T18:00:00.000Z");
  const inMs = (milliseconds: number) => secondsUntil(new Date(now.getTime() + milliseconds), now);
  expect([-5000, 0, 999, 1000, 1999].map(inMs)).toEqual([0, 0, 0, 1, 1]);
});

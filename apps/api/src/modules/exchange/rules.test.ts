import { checkProperty } from "@knit-arcade/properties";
import { double, integer, nat, oneof, record } from "fast-check";
import { expect, it } from "vitest";

import {
  beadsFor,
  DAILY_LIMIT,
  isPossibleAmount,
  largestAmount,
  RATE,
  restOfDay,
} from "./rules.ts";

const POSSIBLE = Array.from({ length: 100 }, (_, index) => (index + 1) * 100);

// [test:currency-exchange/fr-001#1]
it("gives 5 beads for each 100 stitches, whatever else is true for the player", () => {
  expect(RATE).toEqual({ stitches: 100, beads: 5 });
  expect(POSSIBLE.map(beadsFor)).toEqual(POSSIBLE.map((_, index) => (index + 1) * 5));
  // There is nothing that a level, a season or a booster could be passed as.
  expect(beadsFor).toHaveLength(1);
});

it("accepts exactly the positive multiples of 100", async () => {
  expect(POSSIBLE.every(isPossibleAmount)).toBe(true);
  for (const amount of [0, -100, 50, 99, 100.5, 150, Number.NaN, Number.POSITIVE_INFINITY]) {
    expect(isPossibleAmount(amount)).toBe(false);
  }
  const amounts = oneof(integer(), double({ min: -1e9, max: 1e9 }));
  await checkProperty("steps of 100", { arbitrary: amounts }, (amount) => {
    const isMultiple = Number.isInteger(amount) && String(amount).endsWith("00");
    expect(isPossibleAmount(amount)).toBe(amount > 0 && isMultiple);
  });
});

it("names the largest amount that both the balance and the rest of the day allow", async () => {
  expect(DAILY_LIMIT).toBe(5000);
  const situations = record({ stitches: nat(30_000), steps: nat(100) });
  await checkProperty("largest amount", { arbitrary: situations }, ({ stitches, steps }) => {
    const remaining = steps * 100;
    const largest = largestAmount(stitches, remaining);
    const isAllowed = (amount: number) => amount <= stitches && amount <= remaining;
    expect(largest === 0 || isPossibleAmount(largest)).toBe(true);
    expect(isAllowed(largest)).toBe(true);
    expect(isAllowed(largest + 100)).toBe(false);
  });
});

it("leaves nothing of a day on which more than the limit was exchanged before it was lowered", () => {
  expect([0, 4900, 5000, 8000].map(restOfDay)).toEqual([5000, 100, 0, 0]);
});

import { checkProperty, timeLimit } from "@knit-arcade/properties";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  type Interval,
  monthOf,
  nextBooster,
  priceOfDay,
  rewardOfDay,
  stateOfDay,
} from "./rules.ts";

const HOUR_MS = 60 * 60 * 1000;
const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);

// [test:daily-rewards/fr-002#1]
it("rewards each day with 4 stitches more, and with a booster on days 7, 14, 21 and 28", () => {
  const rewards = DAYS.map(rewardOfDay);
  expect(rewards.slice(0, 3).map(({ stitches }) => stitches)).toEqual([44, 48, 52]);
  expect(rewards.map(({ stitches }) => stitches)).toEqual(DAYS.map((day) => 40 + 4 * day));
  const boosters = rewards.flatMap(({ booster }, index) =>
    booster === null ? [] : [[index + 1, booster]],
  );
  expect(boosters).toEqual([
    [7, "xp"],
    [14, "loyalty"],
    [21, "xp"],
    [28, "loyalty"],
  ]);
});

// [test:daily-rewards/fr-007#1]
it("asks twice the stitches for a missed day, and 200 more with a booster", () => {
  expect([1, 5, 6, 31].map(priceOfDay)).toEqual([88, 120, 128, 328]);
  expect([7, 14, 21, 28].map(priceOfDay)).toEqual([336, 392, 448, 504]);
});

// [test:daily-rewards/sc-003#1]
it("returns at most half of the price of any day", () => {
  for (const day of DAYS) {
    expect(rewardOfDay(day).stitches, `day ${day}`).toBeLessThanOrEqual(priceOfDay(day) / 2);
  }
});

// [test:daily-rewards/sc-004#1]
it(
  "loses no time of 100 boosters, whatever their order and distance",
  { timeout: timeLimit(20_000) },
  async () => {
    const grant = fc.record({
      kind: fc.constantFrom("xp" as const, "loyalty" as const),
      // Often the same instant, and often the exact end of a booster.
      pause: fc.oneof(fc.constantFrom(0, 24 * HOUR_MS), fc.nat(72 * HOUR_MS)),
    });
    const grants = fc.array(grant, { minLength: 100, maxLength: 100 });
    await checkProperty("Boosters keep their time", { arbitrary: grants }, (sequence, clock) => {
      const boosters = { xp: [] as Interval[], loyalty: [] as Interval[] };
      for (const { kind, pause } of sequence) {
        clock.moveBy(pause);
        const booster = nextBooster(boosters[kind].at(-1)?.endsAt, clock());
        expect(booster.startsAt.getTime()).toBeGreaterThanOrEqual(clock().getTime());
        boosters[kind].push(booster);
      }
      for (const intervals of Object.values(boosters)) {
        let lastEnd = 0;
        for (const { startsAt, endsAt } of intervals) {
          expect(endsAt.getTime() - startsAt.getTime()).toBe(24 * HOUR_MS);
          expect(startsAt.getTime()).toBeGreaterThanOrEqual(lastEnd);
          lastEnd = endsAt.getTime();
        }
      }
    });
  },
);

describe("The state of a day", () => {
  const today = "2027-01-10";
  const registrationDay = "2027-01-05";

  it.each([
    ["2027-01-04", undefined, "before_registration"],
    ["2027-01-05", undefined, "missed"],
    ["2027-01-09", undefined, "missed"],
    ["2027-01-09", "bought_back", "bought_back"],
    ["2027-01-10", undefined, "available"],
    ["2027-01-10", "claimed", "claimed"],
    ["2027-01-11", undefined, "upcoming"],
  ] as const)("of %s received as %s is %s", (day, way, state) => {
    expect(stateOfDay({ day, today, registrationDay, way })).toBe(state);
  });
});

it("knows the days and the end of a month at both of its edges", () => {
  for (const instant of ["2028-02-01T00:00:00.000Z", "2028-02-29T23:59:59.999Z"]) {
    const { id, endsAt, days } = monthOf(new Date(instant));
    expect([id, days.length, days.at(-1)]).toEqual(["2028-02", 29, "2028-02-29"]);
    expect(endsAt.toISOString()).toBe("2028-03-01T00:00:00.000Z");
  }
  expect(monthOf(new Date("2027-12-31T23:59:59.999Z")).endsAt.getUTCFullYear()).toBe(2028);
});

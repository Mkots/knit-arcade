import { expect, it } from "vitest";

import { describeTimeLeft } from "./time-left.ts";

const DAY = 24 * 60 * 60;
const plain = (seconds: number): string => describeTimeLeft("en", seconds).replaceAll(/\s/g, " ");

it("names the days, and below that hours and minutes", () => {
  expect([31 * DAY, 3 * DAY + 3661, DAY, DAY - 1, 3600, 59, 0, -5].map(plain)).toEqual([
    "31 days",
    "3 days 1 hr 2 min",
    "1 day",
    "1 day",
    "1 hr",
    "1 min",
    "0 min",
    "0 min",
  ]);
});

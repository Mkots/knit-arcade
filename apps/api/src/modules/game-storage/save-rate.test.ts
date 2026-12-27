import { createClock } from "@knit-arcade/properties";
import { expect, it } from "vitest";

import { createSaveRate } from "./save-rate.ts";

const START = new Date("2027-01-04T18:00:00.000Z");

function start() {
  const clock = createClock(START);
  const rate = createSaveRate(clock);
  const pass = (ms: number): void => clock.moveTo(new Date(clock().getTime() + ms));
  const take = (times: number, accountId = "mara", gameId = "yarn"): number[] =>
    Array.from({ length: times }, () => rate.take(accountId, gameId));
  return { rate, pass, take };
}

it("has 5 places, and gives one back every 2 seconds", () => {
  const { pass, take } = start();
  expect(take(7)).toEqual([0, 0, 0, 0, 0, 2000, 2000]);
  pass(1999);
  expect(take(1)).toEqual([1]);
  pass(1);
  expect(take(2)).toEqual([0, 2000]);
  pass(4000);
  expect(take(3)).toEqual([0, 0, 2000]);
  pass(3_600_000);
  expect(take(6)).toEqual([0, 0, 0, 0, 0, 2000]);
});

it("counts each account and each game alone", () => {
  const { take } = start();
  take(5);
  expect(take(1)).toEqual([2000]);
  expect(take(1, "otto")).toEqual([0]);
  expect(take(1, "mara", "buttons")).toEqual([0]);
});

it("forgets a bucket that is full again", () => {
  const { rate, pass, take } = start();
  take(1);
  take(1, "otto");
  expect(rate.size()).toBe(2);
  pass(60_000);
  take(1, "ida");
  expect(rate.size()).toBe(1);
});

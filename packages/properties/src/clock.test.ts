import { expect, it } from "vitest";

import { createClock } from "./clock.ts";

const lastSecond = "2030-01-31T23:59:59.000Z";

it("stands still until the test moves it", () => {
  const clock = createClock(new Date(lastSecond));
  expect([clock(), clock()]).toEqual([new Date(lastSecond), new Date(lastSecond)]);
  clock.moveBy(1000);
  expect(clock().toISOString()).toBe("2030-02-01T00:00:00.000Z");
  clock.moveTo(new Date(lastSecond));
  expect(clock().toISOString()).toBe(lastSecond);
});

it("is not changed through an instant that it gave", () => {
  const clock = createClock(new Date(lastSecond));
  clock().setUTCFullYear(1999);
  expect(clock().toISOString()).toBe(lastSecond);
});

it("refuses what is no instant", () => {
  const clock = createClock(new Date(lastSecond));
  expect(() => clock.moveBy(Number.NaN)).toThrow("no instant");
  expect(() => createClock(new Date("tomorrow"))).toThrow("no instant");
});

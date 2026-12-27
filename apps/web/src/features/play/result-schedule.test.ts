import { expect, it } from "vitest";

import { nextNewsMs, nextReadMs, RESULT_TIMEOUT_MS } from "./result-schedule.ts";

it("reads twice a second at first, then every 5 seconds, and gives up only after 90 seconds", () => {
  const instants: number[] = [];
  let elapsed = 0;
  for (let next = nextReadMs(0); next !== undefined; next = nextReadMs(elapsed)) {
    elapsed += next;
    instants.push(elapsed);
  }
  expect(instants.slice(0, 3)).toEqual([500, 1000, 1500]);
  expect(instants.slice(19, 22)).toEqual([10_000, 15_000, 20_000]);
  expect(instants.at(-1)).toBe(RESULT_TIMEOUT_MS);
  expect(RESULT_TIMEOUT_MS).toBe(90_000);
});

it("still reads at the end when the answers were slow", () => {
  expect(nextReadMs(88_000)).toBe(2000);
  expect(nextReadMs(90_000)).toBeUndefined();
});

it("asks for news after 1, 2, 4, 6 and 9 seconds, also if an answer is slow", () => {
  const instants: number[] = [];
  let elapsed = 0;
  for (let next = nextNewsMs(0); next !== undefined; next = nextNewsMs(elapsed)) {
    elapsed += next;
    instants.push(elapsed);
  }
  expect(instants).toEqual([1000, 2000, 4000, 6000, 9000]);
  expect(nextNewsMs(2500)).toBe(1500);
  expect(nextNewsMs(9000)).toBeUndefined();
});

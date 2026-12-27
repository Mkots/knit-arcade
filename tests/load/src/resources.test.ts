import { expect, it } from "vitest";

import { judgeResources, type Reading } from "./resources.ts";

const reading = (changes: Partial<Reading>): Reading => ({
  service: "api",
  at: 0,
  processors: 1.4,
  memory: 100,
  memoryLimit: 384,
  startedAt: "2026-12-27T10:00:00Z",
  ...changes,
});
const failedNames = (readings: readonly Reading[]): string[] =>
  judgeResources(readings).flatMap(({ met, name }) => (met ? [] : [name]));

it("All services together may use 70 percent of the processors on average", () => {
  const instants = [0, 1].flatMap((at) => [reading({ at }), reading({ at, service: "web" })]);
  expect(failedNames(instants)).toEqual([]);
  expect(judgeResources(instants)[0]?.value).toBeCloseTo(0.7);
  expect(
    failedNames([...instants, reading({ at: 1, service: "valkey", processors: 0.1 })]),
  ).toEqual(["mean use of the processors"]);
});

// [test:platform-quality/fr-008#1]
it("A service that restarted or used too much memory makes the load run fail", () => {
  const web = reading({ service: "web" });
  const restarted = reading({ at: 1, startedAt: "2026-12-27T10:05:00Z" });
  expect(failedNames([reading({}), web, restarted])).toEqual(["restarts of api"]);
  // It is the highest use that counts, and not the last one.
  const full = [reading({ memory: 384 }), web, reading({ at: 1 })];
  expect(failedNames(full)).toEqual(["memory of api"]);
});

it("Services that nobody watched are no evidence", () => {
  expect(() => judgeResources([])).toThrow("Nobody watched");
});

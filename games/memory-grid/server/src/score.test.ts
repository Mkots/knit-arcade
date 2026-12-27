import { describe, expect, test } from "vitest";

import memoryGrid from "./index.ts";
import { findPairs, knownAttempt, makeMismatches } from "./known-attempt.ts";

// [test:memory-grid/fr-008#1]
describe("The score", () => {
  test("The last pair is found after 9 mismatches", () => {
    const attempt = findPairs(makeMismatches(findPairs(knownAttempt, 6), 9), 2);
    expect(memoryGrid.status(attempt)).toEqual({ kind: "completed" });
    expect(memoryGrid.result(attempt).score).toBe(460);
  });

  test.each([
    [0, 1000],
    [1, 940],
    [2, 880],
    [3, 820],
    [4, 760],
    [5, 700],
    [6, 640],
    [7, 580],
    [8, 520],
  ])("of all pairs after %i mismatches is %i", (mismatches, score) => {
    const attempt = findPairs(makeMismatches(findPairs(knownAttempt, 6), mismatches), 2);
    expect(memoryGrid.view(attempt).score).toBe(score);
  });

  test("is 50 for each pair until the last one, whatever the mismatches are", () => {
    const attempts = Array.from({ length: 7 }, (_, pairs) => findPairs(knownAttempt, pairs));
    const scores = attempts.map((attempt) => memoryGrid.view(attempt).score);
    expect(scores).toEqual([0, 50, 100, 150, 200, 250, 300]);
    expect(attempts.map((attempt) => memoryGrid.view(makeMismatches(attempt, 4)).score)).toEqual(
      scores,
    );
    expect(memoryGrid.view(findPairs(knownAttempt, 7)).score).toBe(350);
  });
});

// [test:memory-grid/fr-008-continue#1]
test("The last pair is found after one continue and 12 mismatches", () => {
  const defeated = makeMismatches(findPairs(knownAttempt, 6), 10);
  const attempt = findPairs(makeMismatches(memoryGrid.continue(defeated), 2), 2);
  expect(memoryGrid.status(attempt)).toEqual({ kind: "completed" });
  expect(memoryGrid.view(attempt)).toMatchObject({ mismatches: 12, allowance: 13, score: 400 });
});

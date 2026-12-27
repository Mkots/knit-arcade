import { expect, it } from "vitest";

import { reachableScore, resultOf, scoreOf } from "./score.ts";
import { objectAt, runWith } from "./test-runs.ts";

const performanceOf = (step: number, stars: number) =>
  resultOf(runWith({ step, stars })).performance;

// [test:meteor-rush/fr-006#1]
it("grows the score with time and stars, and has none before the first second", () => {
  expect(scoreOf({ step: 0, stars: 0 })).toBe(0);
  expect(scoreOf({ step: 19, stars: 0 })).toBe(0);
  expect(scoreOf({ step: 20, stars: 0 })).toBe(10);
  expect(scoreOf({ step: 39, stars: 2 })).toBe(110);
  expect(scoreOf({ step: 2400, stars: 24 })).toBe(2400);
});

// [test:meteor-rush/fr-008#1]
it("gives a performance of 291 for a score of 700", () => {
  const run = runWith({ step: 1005, stars: 4, hits: 3, lives: 0 });
  expect(resultOf(run)).toEqual({
    score: 700,
    performance: 291,
    metrics: { playedMs: 50_250, stars: 4, hits: 3 },
  });
  expect(performanceOf(1200, 12)).toBe(500);
  expect(performanceOf(2400, 24)).toBe(1000);
  expect(performanceOf(2399, 24)).toBe(995);
  expect(performanceOf(0, 0)).toBe(0);
});

it("says which score is still possible", () => {
  expect(reachableScore(runWith({}))).toBe(2400);
  // At 45 seconds, 9 of 24 stars have appeared.
  const run = runWith({ step: 900, stars: 3 });
  expect(reachableScore(run)).toBe(1200 + 50 * (3 + 15));
  const withStar = (x: number, y: number) =>
    reachableScore({ ...run, fallingStars: [objectAt(x, y)] }) - reachableScore(run);
  expect(withStar(180, 500)).toBe(50);
  expect(withStar(337.5, 300)).toBe(50);
  // The ship is too slow for this one, and the other one has passed.
  expect(withStar(337.5, 560)).toBe(0);
  expect(withStar(180, 620)).toBe(0);
  expect(reachableScore(runWith({ step: 2400, stars: 20 }))).toBe(2200);
});

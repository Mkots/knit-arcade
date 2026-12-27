import { expect, it } from "vitest";

import meteorRush from "./index.ts";
import { advance, statusOf } from "./run.ts";
import { scoreOf } from "./score.ts";
import type { Run } from "./state.ts";
import { objectAt, runWith } from "./test-runs.ts";

const falling = [objectAt(22.5, 300, 7), objectAt(337.5, 300, 8)];

/** A run that loses its last life in the next step. */
const doomed = (changes: Partial<Run>) =>
  runWith({ lives: 1, meteors: [objectAt(180, 582, 6), ...falling], lastId: 8, ...changes });

// [test:meteor-rush/fr-009#1]
it("goes on with 1 life at the same time and score after a continue", () => {
  const defeated = advance(doomed({ step: 899, stars: 3, target: 100 }));
  expect(scoreOf(defeated)).toBe(600);
  const continued = meteorRush.continue(defeated);
  expect(statusOf(continued)).toEqual({ kind: "running" });
  expect(continued).toMatchObject({ step: 900, lives: 1, stars: 3, shipX: 165, target: null });
  expect(continued.meteors).toEqual([]);
  expect(scoreOf(continued)).toBe(600);

  // 2 seconds of protection.
  let run = continued;
  for (let count = 0; count < 40; count += 1) {
    run = advance({ ...run, meteors: [objectAt(165, 582, 100 + count)] });
    expect(run.lives).toBe(1);
  }
  expect(advance({ ...run, meteors: [objectAt(165, 582, 200)] })).toMatchObject({
    step: 941,
    lives: 0,
  });

  // Nobody else gets one.
  const running = runWith({ step: 900 });
  expect(meteorRush.continue(running)).toBe(running);
});

// [test:meteor-rush/fr-009-star#1]
it("keeps a star on the field, and only removes the meteors", () => {
  const defeated = advance(doomed({ step: 899, fallingStars: [objectAt(180, 540, 5)] }));
  const continued = meteorRush.continue(defeated);
  expect(continued).toMatchObject({ meteors: [], fallingStars: [objectAt(180, 550, 5)] });
  expect(advance(advance(advance(continued)))).toMatchObject({ stars: 1, fallingStars: [] });
});

// [test:meteor-rush/fr-009-late#1]
it("allows no continue with 9.95 seconds of play left, but one with exactly 10", () => {
  const late = advance(doomed({ step: 2200 }));
  expect(late.step).toBe(2201);
  expect(meteorRush.status(late)).toEqual({ kind: "defeated", continueAllowed: false });
  expect(meteorRush.continue(late)).toBe(late);

  const inTime = advance(doomed({ step: 2199 }));
  expect(meteorRush.status(inTime)).toEqual({ kind: "defeated", continueAllowed: true });
  expect(statusOf(meteorRush.continue(inTime))).toEqual({ kind: "running" });
});

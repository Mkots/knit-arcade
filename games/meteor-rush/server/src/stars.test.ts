import { expect, it } from "vitest";

import { advance, statusOf } from "./run.ts";
import { scoreOf } from "./score.ts";
import type { Run } from "./state.ts";
import { objectAt, runWith, seedOf, watchSteps } from "./test-runs.ts";

/** The lanes between two passages of 3 lanes. */
const isIn = (lane: number, passage: number) => lane >= passage && lane <= passage + 2;

function* watchStars(seed: string): Generator<{ step: number; lane: number; run: Run }> {
  let lastId = 0;
  for (const run of watchSteps(seed, 2400)) {
    const star = run.fallingStars.find(({ id }) => id > lastId);
    if (star === undefined) continue;
    lastId = star.id;
    yield { step: run.step, lane: (star.x - 22.5) / 45, run };
  }
}

// [test:meteor-rush/fr-004#1]
it("has 24 stars in shared lanes, and collects a touched one once", () => {
  for (let number = 0; number < 50; number += 1) {
    const stars = [...watchStars(seedOf(number))];
    expect(stars.map(({ step }) => step)).toEqual(
      Array.from({ length: 24 }, (_, index) => 20 + 100 * index),
    );
    for (const { step, lane, run } of stars) {
      expect(isIn(lane, run.nextPassage)).toBe(true);
      // There is no latest wave before the first one, which comes in step 40.
      expect(run.passage === null).toBe(step === 20);
      expect(isIn(lane, run.passage ?? run.nextPassage)).toBe(true);
      const fall = [10, 12, 14, 16][Math.floor(step / 600)];
      expect(run.fallingStars.at(-1)).toMatchObject({ y: -18, fall });
    }
  }

  // The middle of the star comes to 566, which is 26 above that of the ship, and then to 576.
  const early = advance(runWith({ fallingStars: [objectAt(180, 556)] }));
  expect(early).toMatchObject({ stars: 0, fallingStars: [objectAt(180, 566)] });
  const collected = advance({ ...early, protectedUntil: 100 });
  expect(collected).toMatchObject({ stars: 1, fallingStars: [] });
  expect(advance(collected).stars).toBe(1);

  // One that nobody touches is lost.
  const passed = advance(runWith({ fallingStars: [objectAt(22.5, 645)] }));
  expect(passed).toMatchObject({ stars: 0, fallingStars: [] });
});

// [test:meteor-rush/fr-004-same-step#1]
it("counts a star before a meteor of the same step takes the last life", () => {
  const run = advance(
    runWith({
      step: 200,
      lives: 1,
      stars: 2,
      fallingStars: [objectAt(180, 580, 1)],
      meteors: [objectAt(180, 580, 2)],
    }),
  );
  expect(statusOf(run)).toEqual({ kind: "defeated", continueAllowed: true });
  expect(run.stars).toBe(3);
  expect(scoreOf(run)).toBe(100 + 150);
});

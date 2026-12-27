import { expect, it } from "vitest";

import { advance } from "./run.ts";
import type { Run } from "./state.ts";
import { objectAt, runWith } from "./test-runs.ts";

/** A meteor that touches a ship in the middle, and hardly moves. */
const lingering = (id: number, x = 180) => ({ ...objectAt(x, 585, id), fall: 0 });

// [test:meteor-rush/fr-005#1]
it("takes one life for a hit and protects the ship for 1 second", () => {
  // 45 units beside the ship is the next lane, and 32 is where they begin to touch.
  const missed = advance(
    runWith({ step: 100, meteors: [objectAt(225, 582), objectAt(212, 582, 2)] }),
  );
  expect(missed).toMatchObject({ lives: 3, hits: 0 });

  const hit = advance(runWith({ step: 100, meteors: [objectAt(211, 582)] }));
  expect(hit).toMatchObject({ lives: 2, hits: 1, meteors: [], protectedUntil: 121 });

  // A new meteor in each step of the next second.
  let run: Run = hit;
  for (let step = 102; step <= 121; step += 1) {
    run = advance({ ...run, meteors: [objectAt(180, 582, step)] });
    expect(run).toMatchObject({ step, lives: 2 });
    expect(run.meteors.some(({ id }) => id === step)).toBe(true);
  }
  expect(advance(run)).toMatchObject({ step: 122, lives: 1, hits: 2 });
});

// [test:meteor-rush/fr-005-two#1]
it("takes one life when two meteors touch the ship in the same step", () => {
  const run = advance(runWith({ step: 100, meteors: [lingering(1, 170), lingering(2, 190)] }));
  expect(run).toMatchObject({ lives: 2, hits: 1 });
  // The older one is gone, and the other one has no effect now.
  expect(run.meteors.map(({ id }) => id)).toEqual([2]);
  expect(advance(run)).toMatchObject({ lives: 2, hits: 1 });
});

// [test:meteor-rush/fr-005-touching#1]
it("takes a life in the first step without protection from a meteor that still touches the ship", () => {
  const before = runWith({ step: 119, lives: 2, protectedUntil: 120, meteors: [lingering(1)] });
  const last = advance(before);
  expect(last).toMatchObject({ step: 120, lives: 2 });
  expect(advance(last)).toMatchObject({ step: 121, lives: 1, hits: 1 });
});

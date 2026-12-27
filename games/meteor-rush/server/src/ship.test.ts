import { expect, it } from "vitest";

import { advance } from "./run.ts";
import type { Run } from "./state.ts";
import { runWith } from "./test-runs.ts";

/** Where the ship is after each of the next steps. */
function follow(run: Run, steps: number): number[] {
  const places: number[] = [];
  let current = run;
  for (let count = 0; count < steps; count += 1) {
    current = advance(current);
    places.push(current.shipX);
  }
  return places;
}

// [test:meteor-rush/fr-001#1]
it("moves the ship to its target at 15 units a step and stops at the edges", () => {
  expect(runWith({}).shipX).toBe(180);
  expect(follow(runWith({}), 2)).toEqual([180, 180]);
  expect(follow(runWith({ target: 200 }), 3)).toEqual([195, 200, 200]);
  expect(follow(runWith({ target: 172.5 }), 2)).toEqual([172.5, 172.5]);

  expect(follow(runWith({ target: 5000 }), 12).slice(-3)).toEqual([330, 344, 344]);
  expect(follow(runWith({ target: -5000 }), 12).slice(-3)).toEqual([30, 16, 16]);

  // A stop between two steps.
  const [moved = 0] = follow(runWith({ target: 344 }), 1);
  expect(follow(runWith({ shipX: moved, target: null }), 2)).toEqual([195, 195]);
});

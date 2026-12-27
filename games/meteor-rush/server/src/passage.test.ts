import { expect, it } from "vitest";

import { seedOf, watchSteps } from "./test-runs.ts";

const LANES = [0, 1, 2, 3, 4, 5, 6, 7];

/** The free lanes of each wave of a run, seen from its meteors. */
function* watchWaves(seed: string): Generator<{ free: number[]; passage: number }> {
  let lastId = 0;
  for (const { meteors, passage } of watchSteps(seed, 2399)) {
    const lanes = meteors.filter(({ id }) => id > lastId).map(({ x }) => (x - 22.5) / 45);
    lastId = Math.max(lastId, ...meteors.map(({ id }) => id));
    if (lanes.length === 0 || passage === null) continue;
    yield { free: LANES.filter((lane) => !lanes.includes(lane)), passage };
  }
}

// [test:meteor-rush/fr-003#1]
it("leaves a passage in each wave that shares a lane with the next one", () => {
  const passages = new Set<number>();
  const shifts = new Set<number>();
  for (let number = 0; number < 50; number += 1) {
    let before: number | undefined;
    for (const { free, passage } of watchWaves(seedOf(number))) {
      expect(free).toEqual(expect.arrayContaining([passage, passage + 1, passage + 2]));
      if (before !== undefined) shifts.add(passage - before);
      before = passage;
      passages.add(passage);
    }
  }
  // Every place and every allowed way to the next one really comes.
  expect([...passages].toSorted((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5]);
  expect([...shifts].toSorted((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2]);
});

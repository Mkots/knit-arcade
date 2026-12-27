import { expect, it } from "vitest";

import { advance } from "./run.ts";
import { objectAt, runWith, SEED, watchSteps } from "./test-runs.ts";

interface Wave {
  readonly step: number;
  readonly count: number;
  readonly fall: number;
}

/** The first and the last step, the number, and the distances of the waves. */
function summarize(waves: readonly Wave[]): unknown {
  const steps = waves.map(({ step }) => step);
  return {
    first: steps[0],
    last: steps.at(-1),
    waves: waves.length,
    every: [...new Set(steps.slice(1).map((step, index) => step - (steps[index] ?? 0)))],
    meteors: [...new Set(waves.map(({ count }) => count))],
    speeds: [...new Set(waves.map(({ fall }) => fall * 20))],
  };
}

// [test:meteor-rush/fr-002#1]
it("lets the waves of all four intervals come at their times with their number and speed", () => {
  const waves: Wave[] = [];
  let lastId = 0;
  for (const { step, meteors } of watchSteps(SEED, 2399)) {
    const appeared = meteors.filter(({ id }) => id > lastId);
    lastId = Math.max(lastId, ...appeared.map(({ id }) => id));
    if (appeared.length === 0) continue;
    // At the same time, above the field, and each in the middle of another lane.
    expect(new Set(appeared.map(({ y }) => y))).toEqual(new Set([-18]));
    const lanes = appeared.map(({ x }) => (x - 22.5) / 45);
    expect(lanes.every((lane) => Number.isInteger(lane) && lane >= 0 && lane < 8)).toBe(true);
    expect(new Set(lanes).size).toBe(lanes.length);
    waves.push({ step, count: appeared.length, fall: appeared[0]?.fall ?? 0 });
  }

  const between = (from: number, to: number) =>
    summarize(waves.filter(({ step }) => step >= from && step < to));
  const interval = { every: [40], meteors: [2], speeds: [200] };
  expect(between(0, 600)).toEqual({ first: 40, last: 560, waves: 14, ...interval });
  expect(between(600, 1200)).toEqual({
    first: 600,
    last: 1176,
    waves: 19,
    every: [32],
    meteors: [3],
    speeds: [240],
  });
  expect(between(1200, 1800)).toEqual({
    first: 1200,
    last: 1776,
    waves: 25,
    every: [24],
    meteors: [4],
    speeds: [280],
  });
  expect(between(1800, 2400)).toEqual({
    first: 1800,
    last: 2380,
    waves: 30,
    every: [20],
    meteors: [5],
    speeds: [320],
  });
});

it("lets a meteor fall straight down until it is below the field", () => {
  const { meteors } = advance(runWith({ meteors: [objectAt(22.5, 100), objectAt(22.5, 640, 2)] }));
  expect(meteors).toEqual([objectAt(22.5, 110), objectAt(22.5, 650, 2)]);
  expect(advance(runWith({ meteors: [objectAt(22.5, 648)] })).meteors).toEqual([]);
});

import { expect, it } from "vitest";

import { continueRun } from "./continue.ts";
import { startRun } from "./run.ts";
import { countScore, describeResult } from "./score.ts";
import { drawRun, SEED } from "./stand-ins.ts";
import type { Run } from "./state.ts";

const run = startRun(SEED);

// [test:dungeon-run/fr-008#1]
it.each<[string, Partial<Run>, number]>([
  ["completed, 5 chests, 10 health", { status: "completed", cleared: 5, chests: 5 }, 1000],
  ["completed, 4 chests, 6 health", { status: "completed", cleared: 5, chests: 4, health: 6 }, 880],
  [
    "defeated on floor 3 with 3 chests",
    { status: "defeated", cleared: 2, chests: 3, health: 0 },
    360,
  ],
  ["defeated on floor 1 without a chest", { status: "defeated", health: 0 }, 0],
])("counts a run that is %s", (_, changes, score) => {
  expect(describeResult({ ...run, ...changes })).toMatchObject({ score, performance: score });
});

// [test:dungeon-run/fr-008-left#1]
it("gives nothing for health to a player who leaves on floor 4 with 3 chests and 7 health", () => {
  const left: Run = { ...run, floor: 4, cleared: 3, chests: 3, health: 7, turn: 80 };
  expect(describeResult(left)).toEqual({
    score: 480,
    performance: 480,
    metrics: { floorsCleared: 3, chestsOpened: 3, turns: 80, healthLeft: 7, deepestFloor: 4 },
  });
});

it("keeps the points of a defeat after a continue", () => {
  const defeated = drawRun("ESC", { status: "defeated", health: 0, cleared: 2, chests: 1 });
  expect(countScore(continueRun(defeated))).toBe(countScore(defeated));
});

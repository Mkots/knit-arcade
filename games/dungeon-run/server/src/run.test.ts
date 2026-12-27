import { expect, it } from "vitest";

import dungeonRun from "./index.ts";
import { letTimePass, startRun } from "./run.ts";
import { drawRun, move, playAll, SEED, WAIT } from "./stand-ins.ts";

const TWO_STEPS = `E......
  S......
  .......
  .......
  .......
  .......
  ......C`;

// [test:dungeon-run/fr-009#1]
it("ends a run after 300 turns or after 600 seconds, without a continue", () => {
  const run = drawRun(TWO_STEPS);
  const before = playAll(run, Array(299).fill(WAIT));
  expect(dungeonRun.status(before)).toEqual({ kind: "running" });
  const after = playAll(before, [WAIT]);
  expect(dungeonRun.status(after)).toEqual({ kind: "defeated", continueAllowed: false });
  expect(after.health).toBe(10);

  const started = startRun(SEED);
  expect(dungeonRun.status(letTimePass(started, 599_000))).toEqual({ kind: "running" });
  expect(dungeonRun.status(letTimePass(started, 600_000))).toEqual({
    kind: "defeated",
    continueAllowed: false,
  });
});

// [test:dungeon-run/fr-009-last-turn#1]
it("completes a run whose hero takes the stairs of floor 5 in turn 300", () => {
  const run = drawRun(TWO_STEPS, { floor: 5, cleared: 4, turn: 299, health: 4 });
  const last = playAll(run, [move("down")]);
  expect(last.turn).toBe(300);
  expect(dungeonRun.status(last)).toEqual({ kind: "completed" });
  expect(dungeonRun.result(last).score).toBe(600 + 80);
});

// [test:dungeon-run/fr-009-defeat#1]
it("allows no continue if the last health is lost in turn 300", () => {
  const fight = TWO_STEPS.replace("E.", "Em");
  const lastTurn = playAll(drawRun(fight, { turn: 299, health: 1 }), [WAIT]);
  expect(lastTurn.health).toBe(0);
  expect(dungeonRun.status(lastTurn)).toEqual({ kind: "defeated", continueAllowed: false });
  const earlier = playAll(drawRun(fight, { turn: 298, health: 1 }), [WAIT]);
  expect(dungeonRun.status(earlier)).toEqual({ kind: "defeated", continueAllowed: true });
});

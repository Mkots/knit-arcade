import { expect, it } from "vitest";

import dungeonRun from "./index.ts";
import { drawRun, playAll, WAIT } from "./stand-ins.ts";

// [test:dungeon-run/fr-009-waiting#1]
it("leaves 1 second of play to a player who decides for 30 seconds after 599 seconds", () => {
  let run = drawRun(
    `Em.....
    .......
    .......
    .......
    .......
    .......
    C.....S`,
    { health: 1 },
  );
  // The game time is its only clock, and it stands still during the decision. So the next step is the one after 599.
  const letSecondPass = (second: number): void => {
    run = dungeonRun.tick?.(run, { elapsedMs: second * 1000 }) ?? run;
  };
  for (let second = 1; second <= 599; second += 1) letSecondPass(second);
  run = playAll(run, [WAIT]);
  expect(dungeonRun.status(run)).toEqual({ kind: "defeated", continueAllowed: true });

  run = dungeonRun.continue(run);
  expect(dungeonRun.view(run).secondsLeft).toBe(1);
  run = playAll(run, [WAIT]);
  expect(dungeonRun.status(run)).toEqual({ kind: "running" });
  letSecondPass(600);
  expect(dungeonRun.status(run)).toEqual({ kind: "defeated", continueAllowed: false });
});

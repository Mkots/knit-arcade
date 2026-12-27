import { expect, it } from "vitest";

import meteorRush from "./index.ts";
import type { MeteorCommand } from "./messages.ts";
import { advance, startRun, statusOf } from "./run.ts";
import { objectAt, playToTheEnd, runWith, SEED, seedOf } from "./test-runs.ts";

const hitting = { meteors: [objectAt(180, 582)] };

// [test:meteor-rush/fr-007#1]
it("completes a run after 120 seconds and defeats it without lives", () => {
  const late = runWith({ step: 2398 });
  expect(statusOf(advance(late))).toEqual({ kind: "running" });
  const completed = advance(advance(late));
  expect(completed.step).toBe(2400);
  expect(statusOf(completed)).toEqual({ kind: "completed" });
  expect(advance(completed)).toBe(completed);

  const defeated = advance(runWith({ step: 2397, lives: 1, ...hitting }));
  expect(statusOf(defeated)).toEqual({ kind: "defeated", continueAllowed: false });
  expect(advance(defeated)).toBe(defeated);
  expect(statusOf(advance(runWith({ step: 2397, lives: 2, ...hitting })))).toEqual({
    kind: "running",
  });
});

// [test:meteor-rush/fr-007-last-step#1]
it("completes a run that loses its last life in step 2400", () => {
  const run = advance(runWith({ step: 2399, lives: 1, ...hitting }));
  expect(run).toMatchObject({ step: 2400, lives: 0 });
  expect(statusOf(run)).toEqual({ kind: "completed" });
});

/** Plays with a new command at some steps, and gives all views and the result. */
function play(seed: string, commands: ReadonlyMap<number, MeteorCommand>): unknown[] {
  const seen: unknown[] = [];
  const end = playToTheEnd(startRun(seed), (run) => {
    seen.push(meteorRush.view(run));
    const command = commands.get(run.step);
    if (command === undefined) return run;
    const answer = meteorRush.onCommand(run, command, { elapsedMs: run.step * 50 });
    return "state" in answer ? answer.state : run;
  });
  return [...seen, meteorRush.view(end), meteorRush.result(end)];
}

// [test:meteor-rush/fr-011#1]
it("gives the same run for the same seed and commands", () => {
  const commands = new Map<number, MeteorCommand>([
    [10, { kind: "target", x: 0 }],
    [35, { kind: "stop" }],
    [80, { kind: "target", x: 300 }],
    [200, { kind: "target", x: 100.5 }],
  ]);
  const first = play(SEED, commands);
  expect(play(SEED, commands)).toEqual(first);
  expect(first.length).toBeGreaterThan(200);
  // Both have an effect.
  expect(play(seedOf(1), commands)).not.toEqual(first);
  expect(play(SEED, new Map())).not.toEqual(first);
  // The length of a step is fixed, whatever the clock says.
  expect(meteorRush.tickRate).toBe(20);
  const run = startRun(SEED);
  expect(meteorRush.tick?.(run, { elapsedMs: 999_999 })).toEqual(
    meteorRush.tick?.(run, { elapsedMs: 50 }),
  );
});

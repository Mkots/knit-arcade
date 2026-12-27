import { describe, expect, it } from "vitest";

import type { Clock } from "./clock.ts";
import { createGameClock } from "./game-clock.ts";

/** A clock that only moves when the test says so, and then calls what is due as late as it wants. */
function createManualClock() {
  let now = 5000.25;
  const waiting = new Map<() => void, number>();
  const clock: Clock = {
    now: () => now,
    date: () => new Date(0),
    schedule: (run, delay) => {
      waiting.set(run, now + delay);
      return () => void waiting.delete(run);
    },
  };
  function runDue(): boolean {
    const due = [...waiting].find(([, at]) => at <= now);
    if (due === undefined) return false;
    waiting.delete(due[0]);
    due[0]();
    return true;
  }
  return {
    clock,
    /** The process was busy for this time, and only then gets to its timers. */
    beLate: (milliseconds: number) => {
      now += milliseconds;
      while (runDue()) continue;
    },
    pass: (milliseconds: number) => {
      for (let passed = 0; passed < milliseconds; passed += 1) {
        now += 1;
        while (runDue()) continue;
      }
    },
  };
}

function startGame(tickRate: number | undefined) {
  const manual = createManualClock();
  const steps: number[] = [];
  const batches: number[] = [];
  const game = createGameClock({
    clock: manual.clock,
    tickRate,
    onStep: (elapsedMs) => steps.push(elapsedMs),
    onStepsDone: () => batches.push(steps.length),
  });
  game.start();
  return { ...manual, game, steps, batches };
}

// [test:game-server/fr-010#1]
it("makes steps of equal length, and stands still while it is stopped", () => {
  const { game, steps, pass } = startGame(10);
  pass(99);
  expect(steps).toEqual([]);
  pass(1);
  expect(steps).toEqual([100]);
  pass(960);
  expect(steps).toHaveLength(10);

  // A pause or an offer. The part of the step that has passed is kept.
  game.stop();
  pass(60_000);
  expect(steps).toHaveLength(10);
  expect(game.elapsedMs()).toBe(1000);
  game.start();
  pass(39);
  expect(steps).toHaveLength(10);
  pass(1);
  expect(steps.at(-1)).toBe(1100);
});

// [test:game-server/fr-010-late#1]
it("makes up 5 of 8 late steps at once, and the next one a step later", () => {
  const { beLate, pass, steps, batches } = startGame(20);
  beLate(8 * 50);
  expect(steps).toEqual([50, 100, 150, 200, 250]);
  // One view for all of them.
  expect(batches).toEqual([5]);
  pass(49);
  expect(steps).toHaveLength(5);
  pass(1);
  expect(steps.at(-1)).toBe(300);
});

describe("Game time", () => {
  it("stops in the middle of late steps when the game is over", () => {
    const manual = createManualClock();
    const steps: number[] = [];
    const game = createGameClock({
      clock: manual.clock,
      tickRate: 1,
      onStep: (elapsedMs) => {
        steps.push(elapsedMs);
        if (steps.length === 2) game.stop();
      },
      onStepsDone: () => undefined,
    });
    game.start();
    manual.beLate(4000);
    manual.pass(3000);
    expect(steps).toEqual([1000, 2000]);
  });

  it("is measured in whole milliseconds for a game without steps", () => {
    const { game, pass, steps } = startGame(undefined);
    pass(1234);
    game.stop();
    pass(500);
    game.start();
    pass(6);
    expect(game.elapsedMs()).toBe(1240);
    expect(steps).toEqual([]);
  });
});

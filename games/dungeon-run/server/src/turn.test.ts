import { expect, it } from "vitest";

import { startRun } from "./run.ts";
import { drawRun, eventTypes, move, playAll, SEED, WAIT } from "./stand-ins.ts";
import { playTurn } from "./turn.ts";

const QUIET = `E......
  .......
  .......
  .......
  ####...
  ####...
  ....C.S`;

// [test:dungeon-run/fr-004#1]
it("steps, attacks and waits, with one action in each turn", () => {
  const run = drawRun(QUIET);
  const stepped = playAll(run, [
    move("right"),
    move("down"),
    move("left"),
    move("up"),
    move("down"),
  ]);
  expect(stepped.hero).toEqual({ x: 0, y: 1 });
  expect(stepped.turn).toBe(5);

  const waited = playAll(run, [WAIT]);
  expect(waited).toMatchObject({ hero: { x: 0, y: 0 }, turn: 1, lastTurn: [{ type: "waited" }] });

  const besideMoth = drawRun(QUIET.replace("E.", "Em"));
  const attacked = playAll(besideMoth, [move("right")]);
  expect(attacked).toMatchObject({ hero: { x: 0, y: 0 }, monsters: [], health: 10, turn: 1 });
  expect(attacked.lastTurn).toEqual([
    { type: "attacked", number: 1, monster: "moth", isGone: true },
  ]);

  // A beetle needs two attacks, and hits back in the second turn on the floor only if it is still there.
  const besideBeetle = drawRun(QUIET.replace("E.", "Eb"));
  const once = playAll(besideBeetle, [move("right")]);
  expect(once.monsters).toMatchObject([{ kind: "beetle", health: 1 }]);
  expect(once.lastTurn).toEqual([
    { type: "attacked", number: 1, monster: "beetle", isGone: false },
  ]);
  expect(playAll(once, [move("right")])).toMatchObject({ monsters: [], health: 10 });
});

// [test:dungeon-run/fr-004-blocked#1]
it("answers a move against a wall or the border as impossible, and uses no turn", () => {
  const run = startRun(SEED);
  const walled = drawRun(`E#.....
    .......
    .......
    .......
    .......
    .......
    ..C...S`);
  for (const direction of ["up", "left", "right"] as const) {
    expect(playTurn(walled, move(direction))).toBeUndefined();
  }
  expect(playTurn({ ...run, hero: { x: 6, y: 6 } }, move("right"))).toBeUndefined();
  expect(playTurn({ ...run, hero: { x: 6, y: 6 } }, move("down"))).toBeUndefined();
});

// [test:dungeon-run/fr-007#1]
it("opens a chest once, and leads to the next floor over the staircase", () => {
  const run = drawRun(`EC.....
    S......
    .m.....
    .......
    .......
    .......
    .......`);
  const opened = playAll(run, [move("right")]);
  expect(eventTypes(opened).slice(0, 2)).toEqual(["stepped", "chest_opened"]);
  expect(opened).toMatchObject({ chestOpen: true, chests: 1, hero: { x: 1, y: 0 } });

  const back = playAll({ ...opened, monsters: [] }, [move("left"), move("right")]);
  expect(eventTypes(back)).toEqual(["stepped"]);
  expect(back.chests).toBe(1);

  // The moth stands beside the staircase and would attack.
  const beside = {
    ...run,
    monsters: run.monsters.map((moth) => ({ ...moth, at: { x: 1, y: 1 } })),
  };
  const next = playAll(beside, [move("down")]);
  expect(eventTypes(next)).toEqual(["stepped", "floor_cleared"]);
  expect(next).toMatchObject({
    floor: 2,
    cleared: 1,
    health: 10,
    chestOpen: false,
    turnOnFloor: 0,
    status: "running",
  });
  expect(next.monsters).toHaveLength(5);

  const last = playAll({ ...run, floor: 5, cleared: 4 }, [move("down")]);
  expect(last).toMatchObject({ status: "completed", cleared: 5, floor: 5 });
  expect(eventTypes(last)).toEqual(["stepped", "floor_cleared", "completed"]);
});

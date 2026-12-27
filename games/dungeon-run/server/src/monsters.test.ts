import { expect, it } from "vitest";

import type { Position } from "./messages.ts";
import { drawRun, eventTypes, move, playAll, WAIT } from "./stand-ins.ts";
import type { Run } from "./state.ts";

const placesOf = ({ monsters }: Run): Position[] => monsters.map(({ at }) => at);

// [test:dungeon-run/fr-005#1]
it("lets a moth act in every turn and a beetle in every second one, on the shortest way", () => {
  const run = drawRun(`E.....m
    .......
    .......
    #######
    .......
    .......
    b..C..S`);
  // The beetle is locked in and stays. The moth comes closer in each turn.
  const near = playAll(run, [WAIT, WAIT, WAIT, WAIT, WAIT]);
  expect(placesOf(near)).toEqual([
    { x: 1, y: 0 },
    { x: 0, y: 6 },
  ]);
  expect(near.health).toBe(10);
  expect(playAll(near, [WAIT, WAIT]).health).toBe(8);

  const beetle = drawRun(`E...b..
    .......
    .......
    .......
    .......
    .......
    ...C..S`);
  const places = [1, 2, 3, 4, 5, 6].map((turns) =>
    placesOf(playAll(beetle, Array(turns).fill(WAIT))),
  );
  expect(places.map(([at]) => at?.x)).toEqual([4, 3, 3, 2, 2, 1]);
  const beside = playAll(beetle, Array(7).fill(WAIT));
  expect(beside.health).toBe(10);
  const hit = playAll(beside, [WAIT]);
  expect(hit.health).toBe(8);
  expect(hit.lastTurn).toEqual([
    { type: "waited" },
    { type: "hurt", number: 1, monster: "beetle", damage: 2 },
  ]);
});

it("walks around walls, the staircase and a closed chest, and prefers up, right, down, left", () => {
  const detour = drawRun(`E#m....
    .#.....
    .S.....
    .#.....
    .C.....
    .#.....
    .......`);
  // Only the last row leads to the hero.
  expect(placesOf(playAll(detour, [WAIT]))).toEqual([{ x: 2, y: 1 }]);
  expect(placesOf(playAll({ ...detour, chestOpen: true }, Array(5).fill(WAIT)))).toEqual([
    { x: 1, y: 4 },
  ]);
  expect(placesOf(playAll(detour, Array(7).fill(WAIT)))).toEqual([{ x: 1, y: 6 }]);

  const between = `.......
    ...m...
    .......
    .......
    .m.E.m.
    .......
    C..m..S`;
  // Straight ways only. Diagonal places have two equal ones.
  const corners = drawRun(
    between.replaceAll("m", ".").replace(".......\n    ...", "m.....m\n    ..."),
  );
  expect(placesOf(playAll(corners, [WAIT]))).toEqual([
    { x: 1, y: 0 },
    { x: 6, y: 1 },
  ]);
});

// [test:dungeon-run/fr-005-contention#1]
it("gives a cell that two moths want to the one with the lower number", () => {
  // Both only have the free cell at (2, 1) on their shortest way.
  const run = drawRun(`#mm#...
    E..m#..
    #.#....
    .......
    .......
    .......
    C.....S`);
  const next = playAll(run, [WAIT]);
  expect(placesOf(next)).toEqual([
    { x: 1, y: 1 },
    { x: 2, y: 1 },
    { x: 3, y: 1 },
  ]);

  // The second one takes another way that is as short.
  const open = drawRun(`E......
    .m.....
    mm.....
    .......
    .......
    .......
    C.....S`);
  expect(placesOf(playAll(open, [WAIT]))).toEqual([
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
  ]);
});

// [test:dungeon-run/fr-006#1]
it("starts with 10 health, and keeps it from floor to floor", () => {
  const run = drawRun(`Em.....
    S......
    .......
    .......
    .......
    .......
    C......`);
  expect(run.health).toBe(10);
  const hurt = playAll(run, [WAIT, WAIT, WAIT]);
  expect(hurt.health).toBe(7);
  const next = playAll(hurt, [move("down")]);
  expect(next.floor).toBe(2);
  expect(next.health).toBe(7);
});

// [test:dungeon-run/fr-006-zero#1]
it("stops the monsters when the hero has no health left, which is never below 0", () => {
  const drawing = `Em.....
    m......
    .......
    .......
    .......
    .......
    C.....S`;
  const beaten = playAll(drawRun(drawing, { health: 1 }), [WAIT]);
  expect(beaten.health).toBe(0);
  expect(beaten.lastTurn).toEqual([
    { type: "waited" },
    { type: "hurt", number: 1, monster: "moth", damage: 1 },
    { type: "defeated" },
  ]);

  // A beetle takes 2, but there is only 1.
  const beetle = drawRun(drawing.replaceAll("m", "b"), { health: 1, turnOnFloor: 1 });
  expect(playAll(beetle, [WAIT]).health).toBe(0);
  expect(eventTypes(playAll(beetle, [WAIT]))).toEqual(["waited", "hurt", "defeated"]);
});

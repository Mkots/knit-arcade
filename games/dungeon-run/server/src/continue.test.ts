import { expect, it } from "vitest";

import dungeonRun from "./index.ts";
import { drawRun, playAll, WAIT } from "./stand-ins.ts";

// [test:dungeon-run/fr-010#1]
it("goes on with 5 health on the same cell after a continue, and changes nothing else", () => {
  const run = drawRun(
    `.......
    ..m....
    ..E....
    .......
    ....b..
    .......
    C.....S`,
    { floor: 3, cleared: 2, chests: 2, health: 1, turn: 40, playedMs: 70_000 },
  );
  const defeated = playAll(run, [WAIT]);
  expect(dungeonRun.status(defeated)).toEqual({ kind: "defeated", continueAllowed: true });
  const goingOn = dungeonRun.continue(defeated);
  expect(dungeonRun.status(goingOn)).toEqual({ kind: "running" });
  expect(goingOn).toEqual({
    ...defeated,
    health: 5,
    monsters: defeated.monsters.filter(({ kind }) => kind === "beetle"),
    lastTurn: [{ type: "continued" }],
    status: "running",
    continueAllowed: false,
  });
  expect(goingOn.monsters).toHaveLength(1);
  expect(dungeonRun.result(goingOn).score).toBe(dungeonRun.result(defeated).score);
});

// [test:dungeon-run/fr-010-surrounded#1]
it("removes the monsters from all eight cells around the hero, and leaves the walls", () => {
  const defeated = playAll(
    drawRun(
      `.......
      .m##...
      mmE#...
      .#mb..m
      .......
      .......
      C.....S`,
      { health: 1 },
    ),
    [WAIT],
  );
  expect(defeated.health).toBe(0);
  const goingOn = dungeonRun.continue(defeated);
  expect(goingOn.hero).toEqual({ x: 2, y: 2 });
  expect(goingOn.walls).toEqual(defeated.walls);
  // The moth on the left took the last health before the others moved, and only these two stand further away.
  expect(goingOn.monsters.map(({ at }) => at)).toEqual([
    { x: 0, y: 2 },
    { x: 6, y: 3 },
  ]);
  expect(goingOn.health).toBe(5);
});

import { type Random, seedRandom } from "@knit-arcade/game-module";
import { expect, it } from "vitest";

import { neighboursOf } from "./cells.ts";
import { takeFixedFloor } from "./fixed-floors.ts";
import { makeFloor } from "./floor.ts";
import type { Position } from "./messages.ts";
import { startRun } from "./run.ts";
import { SEED } from "./stand-ins.ts";
import type { FloorPlan } from "./state.ts";

const FLOORS = [1, 2, 3, 4, 5];
/** From the table of the requirement. */
const MONSTERS = [
  { moths: 2, beetles: 1 },
  { moths: 3, beetles: 2 },
  { moths: 3, beetles: 3 },
  { moths: 4, beetles: 4 },
  { moths: 4, beetles: 5 },
];

const keyOf = ({ x, y }: Position): string => `${x},${y}`;

/** Every cell that can be reached, with its number of steps. Walks on purpose in another way than the rules. */
function walkFrom(start: Position, blocked: readonly Position[]): Map<string, number> {
  const closed = new Set(blocked.map(keyOf));
  const reached = new Map([[keyOf(start), 0]]);
  let border = [start];
  for (let steps = 1; border.length > 0; steps += 1) {
    border = border.flatMap(neighboursOf).filter((cell) => {
      const isNew = !closed.has(keyOf(cell)) && !reached.has(keyOf(cell));
      if (isNew) reached.set(keyOf(cell), steps);
      return isNew;
    });
  }
  return reached;
}

/** What is wrong with a floor, in words. */
function findProblems(plan: FloorPlan, floor: number): string[] {
  const { walls, entrance, stairs, chest, moths, beetles } = plan;
  const problems: string[] = [];
  const demand = (isTrue: boolean, problem: string): void => {
    if (!isTrue) problems.push(`Floor ${floor}: ${problem}`);
  };
  const all = [...walls, entrance, stairs, chest, ...moths, ...beetles];
  demand(walls.length === 8, "not eight walls");
  demand(moths.length === MONSTERS[floor - 1]?.moths, "wrong number of moths");
  demand(beetles.length === MONSTERS[floor - 1]?.beetles, "wrong number of beetles");
  demand(new Set(all.map(keyOf)).size === all.length, "two things on one cell");
  demand(
    all.every(({ x, y }) => x >= 0 && x < 7 && y >= 0 && y < 7),
    "something outside",
  );
  // 49 cells without the walls and the staircase.
  demand(walkFrom(entrance, [...walls, stairs]).size === 40, "a cell that cannot be reached");
  const steps = walkFrom(entrance, walls);
  const stepsTo = (cell: Position): number => steps.get(keyOf(cell)) ?? 0;
  demand(stepsTo(stairs) >= 6, "the staircase is too close");
  demand(
    [...moths, ...beetles].every((cell) => stepsTo(cell) >= 3),
    "a monster is too close",
  );
  return problems;
}

function makeFloors(random: Random): FloorPlan[] {
  let next = random;
  return FLOORS.map((floor) => {
    const made = makeFloor(next, floor);
    next = made.random;
    return made.plan;
  });
}

// [test:dungeon-run/fr-001#1]
it("starts a run on floor 1 with 3 monsters, and floor 5 has 9", () => {
  const run = startRun(SEED);
  expect(run.floor).toBe(1);
  expect(run.chestOpen).toBe(false);
  expect(run.monsters.map(({ number, kind, health }) => [number, kind, health])).toEqual([
    [1, "moth", 1],
    [2, "moth", 1],
    [3, "beetle", 2],
  ]);
  const plans = makeFloors(seedRandom(SEED));
  expect(run.hero).toEqual(plans[0]?.entrance);
  expect(
    plans.map(({ moths, beetles }) => ({ moths: moths.length, beetles: beetles.length })),
  ).toEqual(MONSTERS);
  for (const [index, plan] of plans.entries()) expect(findProblems(plan, index + 1)).toEqual([]);
});

// [test:dungeon-run/fr-002#1]
it("reaches every cell of a floor without crossing the staircase", () => {
  for (const [index, plan] of makeFloors(seedRandom(SEED)).entries()) {
    const { walls, entrance, stairs, chest, moths, beetles } = plan;
    const withoutStairs = walkFrom(entrance, [...walls, stairs]);
    expect(withoutStairs.size, `Floor ${index + 1}`).toBe(49 - 8 - 1);
    expect(withoutStairs.has(keyOf(chest))).toBe(true);
    const steps = walkFrom(entrance, walls);
    expect(steps.get(keyOf(stairs))).toBeGreaterThanOrEqual(6);
    for (const monster of [...moths, ...beetles]) {
      expect(steps.get(keyOf(monster))).toBeGreaterThanOrEqual(3);
    }
  }
});

// [test:dungeon-run/fr-002-fallback#1]
it.each(FLOORS)("takes the valid fixed layout of floor %i if no try gives a valid one", (floor) => {
  const { plan } = makeFloor(seedRandom(SEED), floor, 0);
  expect(plan).toEqual(takeFixedFloor(floor));
  expect(findProblems(plan, floor)).toEqual([]);
});

// [test:dungeon-run/sc-001#1]
it("gives 50 000 valid floors for 10 000 seeds", { timeout: 120_000 }, () => {
  const problems: string[] = [];
  const layouts = new Set<string>();
  for (let count = 0; count < 10_000; count += 1) {
    const seed = count.toString(16).padStart(32, "0");
    for (const [index, plan] of makeFloors(seedRandom(seed)).entries()) {
      problems.push(...findProblems(plan, index + 1).map((problem) => `${seed} ${problem}`));
      layouts.add(plan.walls.map(keyOf).toSorted().join(" ") + keyOf(plan.stairs));
    }
  }
  expect(problems).toEqual([]);
  // Nearly every floor is another one, so chance and not the fixed layouts made them.
  expect(layouts.size).toBeGreaterThan(49_000);
});

import { nextInt, type Random } from "@knit-arcade/game-module";

import { CELLS } from "./cells.ts";
import { measureDistances } from "./distances.ts";
import { takeFixedFloor } from "./fixed-floors.ts";
import type { Position } from "./messages.ts";
import type { FloorPlan } from "./state.ts";

const WALLS = 8;
const MOTHS = [2, 3, 3, 4, 4];
const BEETLES = [1, 2, 3, 4, 5];
const TRIES = 200;
const MIN_STEPS_TO_STAIRS = 6;
const MIN_STEPS_TO_MONSTER = 3;

/** Draws a floor until it can be solved, and otherwise takes the one that is fixed for this level. */
// [impl:dungeon-run/fr-001#1]
export function makeFloor(
  random: Random,
  floor: number,
  tries = TRIES,
): { readonly plan: FloorPlan; readonly random: Random } {
  let next = random;
  for (let count = 0; count < tries; count += 1) {
    const drawn = drawPlan(next, floor);
    if (isSolvable(drawn.plan)) return drawn;
    next = drawn.random;
  }
  return { plan: takeFixedFloor(floor), random: next };
}

/** Whether every cell can be reached without the staircase, and nothing is too close to the entrance. */
// [impl:dungeon-run/fr-002#1]
function isSolvable({ walls, entrance, stairs, moths, beetles }: FloorPlan): boolean {
  const beside = measureDistances(entrance, [...walls, stairs]);
  const reached = CELLS.filter((cell) => Number.isFinite(beside(cell)));
  if (reached.length !== CELLS.length - walls.length - 1) return false;
  const across = measureDistances(entrance, walls);
  return (
    // Walls all around the staircase make it infinitely far away.
    Number.isFinite(across(stairs)) &&
    across(stairs) >= MIN_STEPS_TO_STAIRS &&
    [...moths, ...beetles].every((monster) => across(monster) >= MIN_STEPS_TO_MONSTER)
  );
}

/** Places everything on cells of its own, wherever chance puts it. */
function drawPlan(random: Random, floor: number): { plan: FloorPlan; random: Random } {
  const free = [...CELLS];
  let next = random;
  const draw = (): Position => {
    const drawn = nextInt(next, free.length);
    next = drawn.random;
    const [cell] = free.splice(drawn.value, 1);
    if (cell === undefined) throw new RangeError("A floor has too few cells");
    return cell;
  };
  const drawMany = (count = 0): Position[] => Array.from({ length: count }, draw);
  const plan = {
    walls: drawMany(WALLS),
    entrance: draw(),
    stairs: draw(),
    chest: draw(),
    moths: drawMany(MOTHS[floor - 1]),
    beetles: drawMany(BEETLES[floor - 1]),
  };
  return { plan, random: next };
}

import { SHIP } from "./messages.ts";
import type { FallingObject, Run } from "./state.ts";

const LEFT = 16;
const RIGHT = 344;
/** Units in a step, which are 300 in a second. */
export const SHIP_SPEED = 15;

/** Moves the ship towards its target. */
// [impl:meteor-rush/fr-001#1]
export function moveShip(run: Run): Run {
  if (run.target === null) return run;
  const target = limit(run.target, LEFT, RIGHT);
  return { ...run, shipX: limit(target, run.shipX - SHIP_SPEED, run.shipX + SHIP_SPEED) };
}

function limit(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Whether the middle of an object is closer to the middle of the ship than both radii together. */
export function touchesShip(
  shipX: number,
  { x, y }: Pick<FallingObject, "x" | "y">,
  radius: number,
): boolean {
  return (x - shipX) ** 2 + (y - SHIP.y) ** 2 < (SHIP.radius + radius) ** 2;
}

import { nextInt } from "@knit-arcade/game-module";

import { SHIP, STAR_RADIUS } from "./messages.ts";
import { laneX, sharedLanes } from "./passage.ts";
import { SHIP_SPEED, touchesShip } from "./ship.ts";
import { type FallingObject, type Run, START_Y } from "./state.ts";
import { intervalAt } from "./waves.ts";

/** The stars of a complete run. */
const STARS = 24;
const FIRST_STEP = 20;
const EVERY = 100;

/** Lets a star appear, if it is time for one, in a lane that is free in the latest wave and in the next one. */
export function addStar(run: Run): Run {
  if ((run.step - FIRST_STEP) % EVERY !== 0) return run;
  const lanes = sharedLanes(run.passage, run.nextPassage);
  const { value, random } = nextInt(run.random, lanes.length);
  const [first = 0] = lanes;
  const id = run.lastId + 1;
  const star = { id, x: laneX(first + value), y: START_Y, fall: intervalAt(run.step).fall };
  return { ...run, fallingStars: [...run.fallingStars, star], lastId: id, random };
}

/** Collects the stars that touch the ship. */
// [impl:meteor-rush/fr-004#1]
export function collectStars(run: Run): Run {
  const left = run.fallingStars.filter((star) => !touchesShip(run.shipX, star, STAR_RADIUS));
  const collected = run.fallingStars.length - left.length;
  return collected === 0 ? run : { ...run, fallingStars: left, stars: run.stars + collected };
}

/** How many stars the ship could still collect if there were no meteors: those to come, and those it can reach in time. */
export function countReachableStars({ step, shipX, fallingStars }: Run): number {
  const appeared = Math.max(0, Math.floor((step - FIRST_STEP) / EVERY) + 1);
  return STARS - appeared + fallingStars.filter((star) => isReachable(shipX, star)).length;
}

function isReachable(shipX: number, { x, y, fall }: FallingObject): boolean {
  const lowest = SHIP.y + SHIP.radius + STAR_RADIUS;
  for (let steps = 1; y + steps * fall < lowest; steps += 1) {
    const way = Math.max(0, Math.abs(x - shipX) - steps * SHIP_SPEED);
    if (touchesShip(x + way, { x, y: y + steps * fall }, STAR_RADIUS)) return true;
  }
  return false;
}

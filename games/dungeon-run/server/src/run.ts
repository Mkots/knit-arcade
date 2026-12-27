import { seedRandom } from "@knit-arcade/game-module";

import { makeFloor } from "./floor.ts";
import { placeMonsters } from "./monsters.ts";
import { FULL_HEALTH, MAX_PLAY_MS, MAX_TURNS, type Run } from "./state.ts";

/** The seed decides everything that chance decides. Commands only decide what the hero does. */
// [impl:dungeon-run/fr-003#1]
export function startRun(seed: string): Run {
  return enterFloor(
    {
      random: seedRandom(seed),
      health: FULL_HEALTH,
      turn: 0,
      playedMs: 0,
      cleared: 0,
      chests: 0,
      lastTurn: [],
      status: "running",
      continueAllowed: false,
    },
    1,
  );
}

type Journey = Pick<
  Run,
  | "random"
  | "health"
  | "turn"
  | "playedMs"
  | "cleared"
  | "chests"
  | "lastTurn"
  | "status"
  | "continueAllowed"
>;

/** Puts the hero at the entrance of this floor, with everything that is kept from floor to floor. */
export function enterFloor(journey: Journey, floor: number): Run {
  const { plan, random } = makeFloor(journey.random, floor);
  return {
    ...journey,
    random,
    floor,
    walls: plan.walls,
    entrance: plan.entrance,
    stairs: plan.stairs,
    chest: plan.chest,
    chestOpen: false,
    hero: plan.entrance,
    turnOnFloor: 0,
    monsters: placeMonsters(plan),
  };
}

/** Ends a run after a turn that took the last health, or that was the last one. */
// [impl:dungeon-run/fr-009#1]
export function endAfterTurn(run: Run): Run {
  if (run.status !== "running") return run;
  const isLast = run.turn >= MAX_TURNS;
  if (run.health > 0 && !isLast) return run;
  // More health would not help without another turn.
  return defeat({ ...run, lastTurn: [...run.lastTurn, { type: "defeated" }] }, !isLast);
}

/** Counts the time of play, and ends the run when it is over. */
export function letTimePass(run: Run, playedMs: number): Run {
  const passed = { ...run, playedMs };
  return playedMs >= MAX_PLAY_MS ? defeat(passed, false) : passed;
}

function defeat(run: Run, continueAllowed: boolean): Run {
  return { ...run, status: "defeated", continueAllowed };
}

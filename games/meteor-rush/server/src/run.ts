import { type GameStatus, seedRandom } from "@knit-arcade/game-module";

import { allowsContinue } from "./continue.ts";
import { takeHit } from "./hits.ts";
import { SHIP } from "./messages.ts";
import { drawFirstPassage } from "./passage.ts";
import { moveShip } from "./ship.ts";
import { addStar, collectStars } from "./stars.ts";
import { type Run, STEPS } from "./state.ts";
import { addWave, letFall } from "./waves.ts";

const LIVES = 3;

export function startRun(seed: string): Run {
  const { value, random } = drawFirstPassage(seedRandom(seed));
  return {
    step: 0,
    shipX: SHIP.startX,
    target: null,
    lives: LIVES,
    protectedUntil: 0,
    stars: 0,
    hits: 0,
    meteors: [],
    fallingStars: [],
    passage: null,
    nextPassage: value,
    lastId: 0,
    random,
  };
}

/** One step of 50 milliseconds. The order counts: a star is collected before a meteor in the same step hits. */
// [impl:meteor-rush/fr-011#1]
export function advance(run: Run): Run {
  if (statusOf(run).kind !== "running") return run;
  const started = { ...run, step: run.step + 1 };
  return takeHit(collectStars(addStar(addWave(letFall(moveShip(started))))));
}

/** The last step completes a run, also if it takes the last life. */
// [impl:meteor-rush/fr-007#1]
export function statusOf(run: Run): GameStatus {
  if (run.step >= STEPS) return { kind: "completed" };
  if (run.lives > 0) return { kind: "running" };
  return { kind: "defeated", continueAllowed: allowsContinue(run) };
}

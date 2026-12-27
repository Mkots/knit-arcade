import type { MeteorView } from "./messages.ts";
import { reachableScore, scoreOf } from "./score.ts";
import { type FallingObject, type Run, STEPS } from "./state.ts";

/** What the player may see. Each field is named here, so nothing else of the run can slip in. */
export function viewOf(run: Run): MeteorView {
  return {
    step: run.step,
    steps: STEPS,
    lives: run.lives,
    score: scoreOf(run),
    reachable: reachableScore(run),
    // What counts is the next step, because this one is over.
    isProtected: run.step < run.protectedUntil,
    ship: { x: run.shipX },
    meteors: run.meteors.map(place),
    stars: run.fallingStars.map(place),
    hits: run.hits,
    collected: run.stars,
  };
}

function place({ id, x, y }: FallingObject): MeteorView["meteors"][number] {
  return { id, x, y };
}

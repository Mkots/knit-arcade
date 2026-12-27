import { METEOR_RADIUS } from "./messages.ts";
import { touchesShip } from "./ship.ts";
import type { Run } from "./state.ts";

const PROTECTED_STEPS = 20;

/** Lets the oldest of the meteors that touch an unprotected ship take a life. */
// [impl:meteor-rush/fr-005#1]
export function takeHit(run: Run): Run {
  if (run.step <= run.protectedUntil) return run;
  // They are in the order in which they appeared.
  const hit = run.meteors.find((meteor) => touchesShip(run.shipX, meteor, METEOR_RADIUS));
  if (hit === undefined) return run;
  return {
    ...run,
    meteors: run.meteors.filter((meteor) => meteor !== hit),
    lives: run.lives - 1,
    hits: run.hits + 1,
    protectedUntil: run.step + PROTECTED_STEPS,
  };
}

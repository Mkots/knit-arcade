import { isTouching } from "./cells.ts";
import type { Run } from "./state.ts";

const HEALTH_AFTER_CONTINUE = 5;

/** Gives the hero health and room on the same cell. Nothing else of the run changes. */
// [impl:dungeon-run/fr-010#1]
export function continueRun(run: Run): Run {
  return {
    ...run,
    health: HEALTH_AFTER_CONTINUE,
    monsters: run.monsters.filter(({ at }) => !isTouching(at, run.hero)),
    lastTurn: [{ type: "continued" }],
    status: "running",
    continueAllowed: false,
  };
}

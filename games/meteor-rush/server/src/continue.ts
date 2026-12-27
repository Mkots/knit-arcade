import { type Run, STEPS, STEPS_PER_SECOND } from "./state.ts";

const SECONDS_WORTH_PLAYING = 10;
const LAST_STEP = STEPS - SECONDS_WORTH_PLAYING * STEPS_PER_SECOND;
const PROTECTED_STEPS = 40;

export function allowsContinue(run: Run): boolean {
  return run.lives === 0 && run.step <= LAST_STEP;
}

/** Lets a defeated run go on with one life and an empty sky. Only the stars stay, so that no purchase costs points. */
// [impl:meteor-rush/fr-009#1]
export function continueRun(run: Run): Run {
  if (!allowsContinue(run)) return run;
  return {
    ...run,
    lives: 1,
    protectedUntil: run.step + PROTECTED_STEPS,
    meteors: [],
    target: null,
  };
}

import { startRun, statusOf, advance } from "./run.ts";
import type { FallingObject, Run } from "./state.ts";

export const SEED = "0123456789abcdef0123456789abcdef";

/** A run in a written state. */
export function runWith(changes: Partial<Run>): Run {
  return { ...startRun(SEED), ...changes };
}

export function objectAt(x: number, y: number, id = 1): FallingObject {
  return { id, x, y, fall: 10 };
}

/** A seed for each number. */
export function seedOf(number: number): string {
  return number.toString(16).padStart(32, "0");
}

/** The states of this many steps, without the first one. Each ship survives, whatever hits it. */
export function* watchSteps(seed: string, steps: number): Generator<Run> {
  let run = startRun(seed);
  for (let count = 0; count < steps; count += 1) {
    run = advance({ ...run, lives: 3 });
    yield run;
  }
}

/** Plays with what `steer` decides before each step, until the run is over. */
export function playToTheEnd(start: Run, steer: (run: Run) => Run): Run {
  let run = start;
  while (statusOf(run).kind === "running") run = advance(steer(run));
  return run;
}

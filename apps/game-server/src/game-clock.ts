import type { Clock } from "./clock.ts";

interface GameClockOptions {
  readonly clock: Clock;
  /** Steps in a second, if the game has them. */
  readonly tickRate: number | undefined;
  /** One step, with the game time at its end. It may stop the clock. */
  readonly onStep: (elapsedMs: number) => void;
  /** After the last of the steps that were due. */
  readonly onStepsDone: () => void;
}

export interface GameClock {
  readonly start: () => void;
  readonly stop: () => void;
  /** Whole milliseconds of game time. */
  readonly elapsedMs: () => number;
}

const MAX_STEPS_AT_ONCE = 5;

/**
 * The time of one game. It passes in steps of equal length, stands still while it is stopped, and falls behind instead of
 * jumping forward when the process is late.
 */
// [impl:game-server/fr-010#1]
export function createGameClock(options: GameClockOptions): GameClock {
  const { clock, tickRate, onStep, onStepsDone } = options;
  const stepMs = tickRate === undefined ? undefined : 1000 / tickRate;
  let steps = 0;
  /** What has passed and belongs to no step yet. Without steps, all of the time. */
  let passedMs = 0;
  let measuredAt: number | undefined;
  let cancel: (() => void) | undefined;

  function measure(): void {
    if (measuredAt === undefined) return;
    const now = clock.now();
    passedMs += now - measuredAt;
    measuredAt = now;
  }

  function waitForStep(): void {
    if (stepMs !== undefined) cancel = clock.schedule(makeSteps, stepMs - passedMs);
  }

  function makeSteps(): void {
    if (stepMs === undefined) return;
    measure();
    const due = Math.floor(passedMs / stepMs);
    // Steps beyond the limit are left out, so their time is gone as well.
    passedMs -= due * stepMs;
    for (let step = 0; step < Math.min(due, MAX_STEPS_AT_ONCE); step += 1) {
      if (measuredAt === undefined) break;
      steps += 1;
      onStep(steps * stepMs);
    }
    if (due > 0) onStepsDone();
    if (measuredAt !== undefined) waitForStep();
  }

  return {
    start: () => {
      if (measuredAt !== undefined) return;
      measuredAt = clock.now();
      waitForStep();
    },
    stop: () => {
      measure();
      measuredAt = undefined;
      cancel?.();
    },
    elapsedMs: () => {
      if (stepMs !== undefined) return steps * stepMs;
      measure();
      return Math.floor(passedMs);
    },
  };
}

import type { Attempt } from "./attempt.ts";
import { PLAY_SECONDS } from "./messages.ts";

/** One step for each second of play time. The Game Server makes none during an interruption or an offer. */
export const STEPS_PER_SECOND = 1;

/** Selections are handled between two steps, so the last step is an exact limit. */
// [impl:memory-grid/fr-006#1]
export function passSecond(attempt: Attempt, elapsedMs: number): Attempt {
  const elapsedSeconds = Math.min(PLAY_SECONDS, Math.floor(elapsedMs / 1000));
  return {
    ...attempt,
    elapsedSeconds,
    phase: elapsedSeconds === PLAY_SECONDS ? "defeated_by_time" : attempt.phase,
  };
}

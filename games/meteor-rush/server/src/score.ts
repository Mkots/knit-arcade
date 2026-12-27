import type { GameResult } from "@knit-arcade/game-module";

import { HIGHEST_SCORE } from "./messages.ts";
import { countReachableStars } from "./stars.ts";
import { type Run, STEPS, STEPS_PER_SECOND } from "./state.ts";

const FOR_A_SECOND = 10;
const FOR_A_STAR = 50;
const HIGHEST_PERFORMANCE = 1000;
const STEP_MS = 1000 / STEPS_PER_SECOND;

/** Points for each full second and each collected star. Neither can become fewer. */
// [impl:meteor-rush/fr-006#1]
export function scoreOf({ step, stars }: Pick<Run, "step" | "stars">): number {
  return FOR_A_SECOND * Math.floor(step / STEPS_PER_SECOND) + FOR_A_STAR * stars;
}

/** The highest score that this run can still end with. */
export function reachableScore(run: Run): number {
  return scoreOf({ step: STEPS, stars: run.stars + countReachableStars(run) });
}

// [impl:meteor-rush/fr-008#1]
export function resultOf(run: Run): GameResult {
  const score = scoreOf(run);
  return {
    score,
    performance: Math.min(
      HIGHEST_PERFORMANCE,
      Math.floor((score * HIGHEST_PERFORMANCE) / HIGHEST_SCORE),
    ),
    metrics: { playedMs: run.step * STEP_MS, stars: run.stars, hits: run.hits },
  };
}

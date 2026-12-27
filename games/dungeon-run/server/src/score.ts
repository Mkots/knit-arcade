import type { GameResult } from "@knit-arcade/game-module";

import type { Run } from "./state.ts";

const FLOOR_POINTS = 120;
const CHEST_POINTS = 40;
const HEALTH_POINTS = 20;

/** The points of a run in any state. Health only counts after the last floor. */
// [impl:dungeon-run/fr-008#1]
export function countScore({
  cleared,
  chests,
  health,
  status,
}: Pick<Run, "cleared" | "chests" | "health" | "status">): number {
  const saved = status === "completed" ? health : 0;
  return cleared * FLOOR_POINTS + chests * CHEST_POINTS + saved * HEALTH_POINTS;
}

export function describeResult(run: Run): GameResult {
  const score = countScore(run);
  return {
    score,
    performance: score,
    metrics: {
      floorsCleared: run.cleared,
      chestsOpened: run.chests,
      turns: run.turn,
      healthLeft: run.health,
      deepestFloor: run.floor,
    },
  };
}

import { seedRandom } from "@knit-arcade/game-module";
import { expect, it } from "vitest";

import dungeonRun from "./index.ts";
import { type Level, play } from "./reference-players.ts";

const RUNS = 1000;
/** A player that walks in circles still ends, because each turn counts. Only blocked moves do not. */
const MAX_DECISIONS = 3000;

/** Every performance of this level, always with the same seeds. The player has random numbers of its own. */
function playRuns(level: Level, count: number): number[] {
  return Array.from({ length: count }, (_, index) => {
    let run = dungeonRun.create({ seed: index.toString(16).padStart(32, "0") });
    let random = seedRandom((index + RUNS).toString(16).padStart(32, "0"));
    for (let left = MAX_DECISIONS; dungeonRun.status(run).kind === "running"; left -= 1) {
      if (left === 0) throw new Error(`Run ${index} of ${level} has no end`);
      const decision = play(level, dungeonRun.view(run), random);
      random = decision.random;
      const answer = dungeonRun.onCommand(run, decision.command, { elapsedMs: 0 });
      if ("state" in answer) run = answer.state;
    }
    return dungeonRun.result(run).performance;
  });
}

function findMedian(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = sorted.length / 2;
  return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

// [test:dungeon-run/fr-021#1]
it("reaches three different results with three levels of skill", { timeout: 180_000 }, () => {
  const levels: readonly Level[] = ["beginner", "average", "careful"];
  const [beginner = 0, average = 0, careful = 0] = levels.map((level) =>
    findMedian(playRuns(level, RUNS)),
  );
  expect(average - beginner).toBeGreaterThanOrEqual(50);
  expect(careful - average).toBeGreaterThanOrEqual(50);
  for (const level of levels) expect(playRuns(level, 20)).toEqual(playRuns(level, 20));
});

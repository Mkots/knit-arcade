import { expect, it } from "vitest";

import { playReferenceGames } from "./reference-games.ts";
import { decide, describeLine, judge, judgeGames } from "./report.ts";
import { runJob } from "./variants.ts";

function report(seed: number) {
  const { measured, gain, beads } = runJob({ seed, players: 200, seasons: 2, judgedFrom: 1 });
  const parts = {
    seeds: judge(measured, seed),
    games: judgeGames(playReferenceGames(50)),
    changes: [],
    exploitations: [],
  };
  const lines = [...parts.seeds, ...parts.games].map(describeLine);
  return { lines, gain, beads, verdict: decide(parts) };
}

// [test:platform-quality/sc-002#1]
it("Two simulations with the same seed have equal reports", { timeout: 60_000 }, () => {
  const first = report(1);
  expect(first.lines.length).toBeGreaterThan(0);
  expect(report(1)).toEqual(first);
  expect(report(2).beads).not.toEqual(first.beads);
});

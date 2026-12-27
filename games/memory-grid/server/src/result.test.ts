import { expect, test } from "vitest";

import memoryGrid from "./index.ts";
import { findPairs, knownAttempt, makeMismatches, pass } from "./known-attempt.ts";

// Which outcome a session gets is tested with the Game Server, in apps/game-server/src/memory-grid.test.ts.
test("The result has the score as performance, and the numbers for the history", () => {
  const attempt = pass(makeMismatches(findPairs(knownAttempt, 3), 2), 42);
  expect(memoryGrid.result(attempt)).toEqual({
    score: 150,
    performance: 150,
    metrics: { pairs: 3, mismatches: 2, playSeconds: 42 },
  });
  const completed = pass(findPairs(knownAttempt, 8), 0);
  expect(memoryGrid.result(completed)).toEqual({
    score: 1000,
    performance: 1000,
    metrics: { pairs: 8, mismatches: 0, playSeconds: 0 },
  });
});

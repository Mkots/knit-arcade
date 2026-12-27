import { expect, test } from "vitest";

import memoryGrid from "./index.ts";
import { findPairs, knownAttempt, makeMismatches, select, trySelect } from "./known-attempt.ts";

// [test:memory-grid/fr-005#1]
test("The tenth mismatch happens with 6 found pairs", () => {
  // More pairs are not possible: after the seventh, the two cards that are left are equal.
  const nine = makeMismatches(findPairs(knownAttempt, 6), 9);
  expect(memoryGrid.status(nine)).toEqual({ kind: "running" });
  expect(memoryGrid.view(nine)).toMatchObject({ mismatches: 9, allowance: 10 });

  const oneOpen = select(nine, 14);
  expect(memoryGrid.status(oneOpen)).toEqual({ kind: "running" });
  const defeated = select(oneOpen, 16);
  expect(memoryGrid.status(defeated)).toEqual({ kind: "defeated", continueAllowed: true });
  expect(memoryGrid.view(defeated)).toMatchObject({ pairs: 6, mismatches: 10, score: 300 });
  expect(trySelect(defeated, 13)).toEqual({ rejected: "not_running" });
});

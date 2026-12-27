import { expect, test } from "vitest";

import memoryGrid from "./index.ts";
import { findPairs, knownAttempt, makeMismatches, pass, select } from "./known-attempt.ts";

// [test:memory-grid/fr-007#1]
test("A confirmed continue allows three more mismatches and keeps the board", () => {
  const defeated = makeMismatches(pass(findPairs(knownAttempt, 4), 70), 10);
  const continued = memoryGrid.continue(defeated);
  expect(memoryGrid.status(continued)).toEqual({ kind: "running" });
  expect(memoryGrid.view(continued)).toEqual({ ...memoryGrid.view(defeated), allowance: 13 });
  expect(memoryGrid.view(continued)).toMatchObject({
    pairs: 4,
    mismatches: 10,
    remainingSeconds: 110,
  });

  // The last mismatch is still visible, and the next selection closes it.
  const next = select(continued, 9);
  expect(memoryGrid.view(next).cards.filter(({ state }) => state === "open")).toHaveLength(1);
  expect(memoryGrid.status(makeMismatches(continued, 2))).toEqual({ kind: "running" });
  expect(memoryGrid.view(pass(continued, 1)).remainingSeconds).toBe(109);
});

// [test:memory-grid/fr-007-twice#1]
test("The second continue is used up by mismatch 16", () => {
  const start = pass(findPairs(knownAttempt, 2), 30);
  const second = memoryGrid.continue(makeMismatches(start, 10));
  const third = memoryGrid.continue(makeMismatches(second, 3));
  expect(memoryGrid.view(third)).toMatchObject({ mismatches: 13, allowance: 16 });

  const fifteen = makeMismatches(third, 2);
  expect(memoryGrid.status(fifteen)).toEqual({ kind: "running" });
  const defeated = makeMismatches(fifteen, 1);
  expect(memoryGrid.status(defeated)).toEqual({ kind: "defeated", continueAllowed: true });
  expect(memoryGrid.view(defeated)).toMatchObject({
    pairs: 2,
    mismatches: 16,
    remainingSeconds: 150,
    score: 100,
  });
});

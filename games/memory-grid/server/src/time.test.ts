import { expect, test } from "vitest";

import memoryGrid from "./index.ts";
import {
  findPairs,
  knownAttempt,
  makeMismatches,
  pass,
  select,
  trySelect,
} from "./known-attempt.ts";

// [test:memory-grid/fr-006#1]
test("The time runs out, and the attempt ends without an offer", () => {
  // A step is a second, so the end is never later than that.
  expect(memoryGrid.tickRate).toBe(1);
  const attempt = select(findPairs(knownAttempt, 5), 11);
  const nearlyOver = pass(attempt, 179);
  expect(memoryGrid.status(nearlyOver)).toEqual({ kind: "running" });
  expect(memoryGrid.view(nearlyOver).remainingSeconds).toBe(1);

  const over = pass(nearlyOver, 1);
  expect(memoryGrid.status(over)).toEqual({ kind: "defeated", continueAllowed: false });
  // The one open card is worth nothing.
  expect(memoryGrid.result(over)).toEqual({
    score: 250,
    performance: 250,
    metrics: { pairs: 5, mismatches: 0, playSeconds: 180 },
  });
  expect(memoryGrid.continue(over)).toBe(over);
});

// [test:memory-grid/fr-006-late#1]
test("Card 16 for the last pair is selected when 180 seconds are over", () => {
  const lastCard = select(findPairs(knownAttempt, 7), 15);
  const inTime = select(pass(lastCard, 179), 16);
  expect(memoryGrid.status(inTime)).toEqual({ kind: "completed" });

  const late = pass(lastCard, 180);
  expect(trySelect(late, 16)).toEqual({ rejected: "not_running" });
  expect(memoryGrid.view(late).cards[15]).toEqual({ state: "closed" });
  expect(memoryGrid.status(late)).toEqual({ kind: "defeated", continueAllowed: false });
  expect(memoryGrid.result(late).score).toBe(350);
});

test("The card for the tenth mismatch is selected when 180 seconds are over", () => {
  const late = pass(select(makeMismatches(knownAttempt, 9), 14), 180);
  expect(trySelect(late, 16)).toEqual({ rejected: "not_running" });
  expect(memoryGrid.view(late).mismatches).toBe(9);
  expect(memoryGrid.status(late)).toEqual({ kind: "defeated", continueAllowed: false });
});

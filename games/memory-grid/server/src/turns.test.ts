import { expect, test } from "vitest";

import type { Attempt } from "./attempt.ts";
import memoryGrid from "./index.ts";
import { findPairs, knownAttempt, pass, select } from "./known-attempt.ts";
import type { MemoryGridView } from "./messages.ts";

const show = (attempt: Attempt): MemoryGridView => memoryGrid.view(attempt);
const statesOf = (attempt: Attempt): string =>
  show(attempt)
    .cards.map(({ state }) => state.charAt(0))
    .join("");

// [test:memory-grid/fr-002#1]
test("Two equal cards stay visible as a pair, and two different ones count as a mismatch", () => {
  const one = select(knownAttempt, 1);
  expect(statesOf(one)).toBe("occccccccccccccc");
  expect(show(one)).toMatchObject({
    mismatches: 0,
    lastTurn: { number: 1, kind: "opened", cards: [1] },
  });

  const pair = select(one, 2);
  expect(statesOf(pair)).toBe("ffcccccccccccccc");
  expect(show(pair)).toMatchObject({
    pairs: 1,
    mismatches: 0,
    score: 50,
    lastTurn: { number: 2, kind: "pair", cards: [1, 2] },
  });

  const mismatch = select(pair, 3, 5);
  expect(statesOf(mismatch)).toBe("ffococcccccccccc");
  expect(show(mismatch)).toMatchObject({
    pairs: 1,
    mismatches: 1,
    score: 50,
    lastTurn: { number: 4, kind: "mismatch", cards: [3, 5] },
  });
  // Only the next selection closes them, and no time does.
  expect(statesOf(pass(mismatch, 60))).toBe("ffococcccccccccc");

  const next = select(mismatch, 7);
  expect(statesOf(next)).toBe("ffccccoccccccccc");
  expect(show(next)).toMatchObject({
    mismatches: 1,
    lastTurn: { number: 5, kind: "opened", cards: [7] },
  });
  // One of the two closed cards can be opened again.
  expect(show(select(next, 3, 4, 3))).toMatchObject({ pairs: 2, mismatches: 2 });
  expect(memoryGrid.status(findPairs(knownAttempt, 7))).toEqual({ kind: "running" });
});

// [test:memory-grid/fr-002-burst#1]
test("Cards 1, 2 and 3 are selected before the first answer arrives", () => {
  const state = select(knownAttempt, 1, 3, 5);
  expect(statesOf(state)).toBe("ccccoccccccccccc");
  expect(show(state)).toMatchObject({ mismatches: 1, lastTurn: { number: 3, cards: [5] } });
  // The same three selections with pauses between them lead to the same state.
  const paused = select(pass(select(pass(select(knownAttempt, 1), 1), 3), 1), 5);
  expect({ ...paused, elapsedSeconds: 0 }).toEqual(state);
});

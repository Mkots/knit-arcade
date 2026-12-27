import { describe, expect, test } from "vitest";

import type { Attempt } from "./attempt.ts";
import memoryGrid from "./index.ts";
import {
  findPairs,
  knownAttempt,
  makeMismatches,
  pass,
  select,
  trySelect,
} from "./known-attempt.ts";

/** Selects a card. Tells the code of its refusal, unless something changed. */
function refusalOf(attempt: Attempt, card: number): string {
  const before = JSON.stringify(attempt);
  const answer = trySelect(attempt, card);
  if (JSON.stringify(attempt) !== before) return "The attempt changed";
  return "rejected" in answer ? answer.rejected : "It was not refused";
}

// [test:memory-grid/fr-003#1]
test("Selecting an open or found card changes nothing", () => {
  const pairAndOne = select(knownAttempt, 1, 2, 3);
  expect(refusalOf(pairAndOne, 1)).toBe("card_already_found");
  expect(refusalOf(pairAndOne, 2)).toBe("card_already_found");
  expect(refusalOf(pairAndOne, 3)).toBe("card_already_open");

  const mismatch = select(pairAndOne, 5);
  expect(refusalOf(mismatch, 3)).toBe("card_already_open");
  expect(refusalOf(mismatch, 5)).toBe("card_already_open");

  // The Game Server refuses these before the module sees them, and the module would not follow them either.
  expect(refusalOf(makeMismatches(knownAttempt, 10), 1)).toBe("not_running");
  expect(refusalOf(pass(knownAttempt, 180), 1)).toBe("not_running");
  expect(refusalOf(findPairs(knownAttempt, 8), 1)).toBe("not_running");
});

// [test:memory-grid/fr-003-double#1]
test("Card 6 is selected twice as the second card of a turn", () => {
  const turn = select(knownAttempt, 1, 6);
  expect(refusalOf(turn, 6)).toBe("card_already_open");
  const { cards, mismatches } = memoryGrid.view(turn);
  expect(mismatches).toBe(1);
  expect([cards[0]?.state, cards[5]?.state]).toEqual(["open", "open"]);
});

// [test:memory-grid/fr-003-unknown#1]
describe("Card 17 is requested", () => {
  test.each([
    ["card 17", { kind: "open", card: 17 }],
    ["card 0", { kind: "open", card: 0 }],
    ["a part of a card", { kind: "open", card: 1.5 }],
    ["no card", { kind: "open" }],
    ["a card as text", { kind: "open", card: "1" }],
    ["another command", { kind: "win" }],
    ["nothing", null],
  ])("%s does not pass the schema", (_, command) => {
    expect(memoryGrid.commandSchema.safeParse(command).success).toBe(false);
  });

  test("and the rules refuse it as well", () => {
    expect(refusalOf(select(knownAttempt, 1), 17)).toBe("unknown_card");
  });
});

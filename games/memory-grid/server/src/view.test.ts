import { expect, test } from "vitest";
import { z } from "zod";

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

const FIELDS =
  /^(?:cards|state|motif|pairs|mismatches|allowance|remainingSeconds|score|lastTurn|number|kind)$/;

/** Every name in a message, wherever it is. */
function namesIn(text: string): string[] {
  const names: string[] = [];
  JSON.parse(text, (name: string, value: unknown) => {
    if (name !== "" && !/^\d+$/.test(name)) names.push(name);
    return value;
  });
  return names;
}

/** Changes all closed cards, and expects the same bytes: then the message says nothing about them. */
function expectNoSecret(attempt: Attempt): void {
  const visible = new Set([...attempt.found, ...attempt.open]);
  const closed = attempt.deck.filter((_, index) => !visible.has(index + 1));
  const text = JSON.stringify(memoryGrid.view(attempt));
  for (let shift = 0; shift <= closed.length; shift += 1) {
    const others = [...closed.slice(shift), ...closed.slice(0, shift)].toReversed();
    const deck = attempt.deck.map((motif, index) =>
      visible.has(index + 1) ? motif : (others.shift() ?? motif),
    );
    const other = { ...attempt, deck };
    expect(JSON.stringify(memoryGrid.view(other))).toBe(text);
    expect(JSON.stringify(memoryGrid.result(other))).toBe(
      JSON.stringify(memoryGrid.result(attempt)),
    );
    for (const card of visible) expect(trySelect(other, card)).toEqual(trySelect(attempt, card));
  }

  expect(namesIn(text).filter((name) => !FIELDS.test(name))).toEqual([]);
  expect(text.match(/"motif"/g) ?? []).toHaveLength(visible.size);
  const { cards } = z.object({ cards: z.array(z.unknown()) }).parse(JSON.parse(text));
  const hidden = cards.filter((_, index) => !visible.has(index + 1));
  expect(hidden).toEqual(closed.map(() => ({ state: "closed" })));
}

// [test:memory-grid/fr-004#1]
test("No message shows the motif of a closed card, also after the end", () => {
  const seed = "00112233445566778899aabbccddeeff";
  expectNoSecret(memoryGrid.create({ seed }));
  expect(JSON.stringify(memoryGrid.view(memoryGrid.create({ seed })))).not.toContain(seed);

  const mismatch = select(knownAttempt, 1, 3);
  const lost = makeMismatches(findPairs(knownAttempt, 3), 10);
  const moments: readonly Attempt[] = [
    select(knownAttempt, 1),
    mismatch,
    // Cards 1 and 3 were open before.
    select(mismatch, 5),
    findPairs(knownAttempt, 4),
    lost,
    memoryGrid.continue(lost),
    pass(select(knownAttempt, 1, 3, 5), 180),
    findPairs(knownAttempt, 8),
  ];
  for (const moment of moments) expectNoSecret(moment);
});

import { createHash } from "node:crypto";

import { expect, test } from "vitest";

import memoryGrid from "./index.ts";
import {
  createReferencePlayer,
  REFERENCE_LEVELS,
  type ReferenceLevel,
} from "./reference-players.ts";

const ATTEMPTS = 1000;
const seedOf = (text: string): string =>
  createHash("sha256").update(text).digest("hex").slice(0, 32);

/** Plays one attempt without a limit of time, and returns its score and how many selections it took. */
function play(level: ReferenceLevel, number: number): { score: number; selections: number } {
  const player = createReferencePlayer(seedOf(`player ${level} ${number}`), level);
  let attempt = memoryGrid.create({ seed: seedOf(`deck ${number}`) });
  let selections = 0;
  while (memoryGrid.status(attempt).kind === "running") {
    const command = player(memoryGrid.view(attempt));
    const answer = memoryGrid.onCommand(attempt, command, { elapsedMs: 0 });
    // It never selects a card without an effect.
    if ("rejected" in answer) throw new Error(`Refused: ${answer.rejected}`);
    attempt = answer.state;
    selections += 1;
  }
  return { score: memoryGrid.result(attempt).score, selections };
}

function medianOf(level: ReferenceLevel): number {
  const scores = Array.from({ length: ATTEMPTS }, (_, number) => play(level, number).score);
  return scores.toSorted((a, b) => a - b)[ATTEMPTS / 2] ?? 0;
}

test("A reference player with a better memory reaches more", () => {
  const medians = {
    beginner: medianOf("beginner"),
    regular: medianOf("regular"),
    expert: medianOf("expert"),
  };
  console.info("Median scores of the reference players", medians);
  expect(Object.keys(REFERENCE_LEVELS)).toEqual(Object.keys(medians));
  expect(medians.beginner).toBeLessThan(medians.regular);
  expect(medians.regular).toBeLessThan(medians.expert);
  // Thousands of whole games take longer on a busy machine.
}, 60_000);

test("The same seed gives the same attempt", () => {
  expect(play("regular", 7)).toEqual(play("regular", 7));
});

import { expect, it } from "vitest";

import { coveredStakes, DEMO, makeChoice } from "./make-choice.ts";

const KEY = "0199d2b0-5555-7000-8000-000000000005";
const TOURNAMENT = "0199d2b0-7c1e-7a30-8a51-3f0c2b9e4d10";
const createKey = () => KEY;

// [test:game-catalog/fr-014-tournament#1]
it("carries the tournament only for a stake on the page of a tournament", () => {
  expect(makeChoice(50, TOURNAMENT, createKey)).toEqual({
    mode: "paid",
    stake: 50,
    tournamentId: TOURNAMENT,
    operationKey: KEY,
  });
  expect(makeChoice(50, undefined, createKey)).toStrictEqual({
    mode: "paid",
    stake: 50,
    operationKey: KEY,
  });
  expect(DEMO).toStrictEqual({ mode: "demo" });
});

it.each([
  [0, []],
  [9, []],
  [10, [10]],
  [60, [10, 20, 50]],
  [99, [10, 20, 50]],
  [100, [10, 20, 50, 100]],
])("lets %i beads cover the stakes %j", (beads, stakes) => {
  expect(coveredStakes(beads)).toEqual(stakes);
});

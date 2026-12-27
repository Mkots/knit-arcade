import { describe, expect, it } from "vitest";

import { chooseTrio } from "./choice.ts";
import { type Goal, measureProgress } from "./rules.ts";
import { playAt } from "./test-history.ts";

// [test:daily-quests/fr-007#1]
it("A new player gets the fixed trio", () => {
  const input = { accountId: "new", day: "2027-01-14", offered: ["a", "b", "c"], history: [] };
  const firstSteps = { gameId: null, reason: "first_steps" };
  for (const enabled of [["play_sessions", "rare_game"] as const, []]) {
    // Switching kinds off changes nothing about it.
    expect(chooseTrio({ ...input, enabled: new Set(enabled) })).toEqual([
      { difficulty: "easy", kind: "play_sessions", target: 2, ...firstSteps },
      { difficulty: "medium", kind: "total_performance", target: 1000, ...firstSteps },
      { difficulty: "hard", kind: "reach_performance", target: 500, ...firstSteps },
    ]);
  }
});

// [test:daily-quests/fr-011#1]
describe("Progress is a number, a sum or the best result, and never above the target", () => {
  const sessions = [
    playAt("2027-01-14T08:00:00.000Z", "a", 300),
    playAt("2027-01-14T09:00:00.000Z", "b", 520),
    playAt("2027-01-14T10:00:00.000Z", "a", 410),
    playAt("2027-01-14T11:00:00.000Z", "a", 0),
  ];
  const cases: readonly [
    kind: Goal["kind"],
    gameId: string | null,
    target: number,
    progress: number,
    completedBy: number | undefined,
  ][] = [
    ["play_sessions", null, 6, 4, undefined],
    ["play_sessions", null, 2, 2, 1],
    ["total_performance", null, 1500, 1230, undefined],
    ["total_performance", null, 800, 800, 1],
    ["reach_performance", null, 700, 520, undefined],
    ["reach_performance", null, 500, 500, 1],
    ["reach_performance", "a", 500, 410, undefined],
    ["reach_performance", "a", 410, 410, 2],
    ["favourite_game", "a", 4, 3, undefined],
    ["favourite_game", "a", 2, 2, 2],
    ["rare_game", "b", 1, 1, 1],
    ["rare_game", "c", 1, 0, undefined],
    ["different_games", null, 3, 2, undefined],
    ["different_games", null, 2, 2, 1],
  ];
  it.each(cases)("%s in %s for %i", (kind, gameId, target, progress, completedBy) => {
    expect(measureProgress({ kind, gameId, target }, sessions)).toEqual({
      progress,
      completedBy: completedBy === undefined ? undefined : sessions[completedBy],
    });
  });

  it("without a session", () => {
    const goal = { kind: "total_performance", gameId: null, target: 200 } as const;
    expect(measureProgress(goal, [])).toEqual({ progress: 0, completedBy: undefined });
  });
});

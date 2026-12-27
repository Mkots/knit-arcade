import { QUEST_KINDS, type QuestDifficulty, type QuestKind } from "@knit-arcade/contracts";
import { describe, expect, it } from "vitest";

import {
  type ChoiceInput,
  chooseOne,
  chooseTrio,
  findGames,
  findTarget,
  readHabits,
} from "./choice.ts";
import type { PlayedSession } from "./rules.ts";
import { playAt } from "./test-history.ts";

const DAY = "2027-01-14";
const ALL = new Set(QUEST_KINDS);

/** Sessions on the days of January 2027 from the 1st on: for each day, the performances by game. */
const play = (...days: readonly Readonly<Record<string, readonly number[]>>[]): PlayedSession[] =>
  days.flatMap((games, index) => {
    const start = Date.UTC(2027, 0, index + 1, 12);
    return Object.entries(games)
      .flatMap(([gameId, results]) => results.map((performance) => ({ gameId, performance })))
      .map(({ gameId, performance }, minute) =>
        playAt(new Date(start + minute * 60_000), gameId, performance),
      );
  });

const describeInput = (change: Partial<ChoiceInput>): ChoiceInput => ({
  accountId: "account",
  day: DAY,
  offered: ["a", "b", "c"],
  history: [],
  enabled: ALL,
  ...change,
});

/** The kinds that many players with the same history get for a difficulty. */
const countKinds = (
  difficulty: QuestDifficulty,
  change: Partial<ChoiceInput>,
  used: readonly QuestKind[] = [],
  players = 6000,
): Map<QuestKind | undefined, number> => {
  const counts = new Map<QuestKind | undefined, number>();
  for (let player = 0; player < players; player += 1) {
    const input = describeInput({ ...change, accountId: `account-${player}` });
    const kind = chooseOne(input, difficulty, used, "")?.kind;
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  return counts;
};

const REGULAR = play({ a: [500, 600], b: [400] }, { a: [560, 550], b: [300, 310] });

// [test:daily-quests/fr-003#1]
it("The same player, day, history and games give the same quests", () => {
  const input = describeInput({ history: REGULAR });
  const trio = chooseTrio(input);
  expect(chooseTrio(structuredClone(input))).toEqual(trio);
  // Not even the order in which the platform finds them matters.
  const shuffled = {
    ...input,
    history: REGULAR.toReversed(),
    offered: ["c", "a", "b"],
    enabled: new Set(QUEST_KINDS.toReversed()),
  };
  expect(chooseTrio(shuffled)).toEqual(trio);

  const others = [
    ...Array.from({ length: 20 }, (_, index) => ({ accountId: `account-${index}` })),
    ...Array.from({ length: 9 }, (_, index) => ({ day: `2027-01-0${index + 1}` })),
  ].map((change) => JSON.stringify(chooseTrio({ ...input, ...change })));
  expect(new Set(others).size).toBeGreaterThan(10);
});

/** How far the numbers are from being equal at most, and the kinds that were found. */
const compareCounts = (counts: ReadonlyMap<QuestKind | undefined, number>) => {
  const mean = 6000 / counts.size;
  const deviations = Array.from(counts.values(), (count) => Math.abs(count / mean - 1));
  return { kinds: new Set(counts.keys()), isEven: Math.max(...deviations) < 0.12 };
};

// [test:daily-quests/fr-004#1]
describe("Each possible kind is chosen about equally often", () => {
  it("among all kinds", () => {
    const easy = QUEST_KINDS.filter((kind) => kind !== "different_games");
    expect(compareCounts(countKinds("easy", { history: REGULAR }))).toEqual({
      kinds: new Set(easy),
      isEven: true,
    });
    expect(compareCounts(countKinds("medium", { history: REGULAR }))).toEqual({
      kinds: new Set(QUEST_KINDS),
      isEven: true,
    });
    expect(compareCounts(countKinds("hard", { history: REGULAR }))).toEqual({
      kinds: new Set(QUEST_KINDS),
      isEven: true,
    });
  });

  it("without those that are used or switched off", () => {
    const enabled = new Set(QUEST_KINDS.filter((kind) => kind !== "rare_game"));
    const counts = countKinds("hard", { history: REGULAR, enabled }, ["play_sessions"]);
    expect(compareCounts(counts)).toEqual({
      kinds: new Set([
        "total_performance",
        "reach_performance",
        "favourite_game",
        "different_games",
      ]),
      isEven: true,
    });
  });

  it("without different games if there are too few", () => {
    const change = { history: REGULAR, offered: ["a", "b"] };
    expect(countKinds("medium", change).has("different_games")).toBe(true);
    expect(countKinds("hard", change).has("different_games")).toBe(false);
  });
});

// [test:daily-quests/fr-004-one-game#1]
it("Only one game is offered", () => {
  for (const difficulty of ["easy", "medium", "hard"] as const) {
    const kinds = countKinds(difficulty, { history: REGULAR, offered: ["a"] }, [], 500);
    expect(new Set(kinds.keys())).toEqual(
      new Set(["play_sessions", "total_performance", "reach_performance", "favourite_game"]),
    );
  }
});

/** The targets of the easy, the medium and the hard quest. */
const findTargets = (kind: QuestKind, history: readonly PlayedSession[], gameId?: string) =>
  (["easy", "medium", "hard"] as const).map((difficulty) =>
    findTarget(kind, difficulty, readHabits(history), gameId),
  );

/** So many sessions on each of three days, all with the same performance. */
const playEvenly = (sessions: number, performance: number, gameId = "a") => {
  const day = { [gameId]: Array.from({ length: sessions }, () => performance) };
  return play(day, day, day);
};

// [test:daily-quests/fr-005#1]
describe("Every target follows the table", () => {
  it("for the player of the example", () => {
    const history = playEvenly(4, 520);
    expect(findTargets("play_sessions", history)).toEqual([2, 4, 6]);
    expect(findTargets("total_performance", history)).toEqual([1000, 1550, 2600]);
    expect(findTargets("reach_performance", playEvenly(4, 560), "a")).toEqual([410, 560, 660]);
    expect(findTargets("favourite_game", history)).toEqual([1, 2, 4]);
    expect(findTargets("rare_game", history)).toEqual([1, 2, 3]);
    expect(findTargets("different_games", history)).toEqual([undefined, 2, 3]);
  });

  it("rounded down", () => {
    const history = playEvenly(7, 333);
    expect(findTargets("play_sessions", history)).toEqual([3, 6, 10]);
    // 1165.5, 1748.25 and 2913.75
    expect(findTargets("total_performance", history)).toEqual([1150, 1700, 2900]);
    expect(findTargets("reach_performance", history, "a")).toEqual([180, 330, 430]);
    expect(findTargets("favourite_game", history)).toEqual([2, 3, 7]);
  });

  it("with the performance in all games if one was played less than three times", () => {
    const twice = [...playEvenly(3, 400), ...play({ b: [900, 900] })];
    expect(findTargets("reach_performance", twice, "b")).toEqual([250, 400, 500]);
    const often = [...twice, ...play({ b: [900] })];
    expect(findTargets("reach_performance", often, "b")).toEqual([500, 700, 850]);
  });

  it("with the lower limits after a performance of 0", () => {
    const history = playEvenly(1, 0);
    expect(findTargets("play_sessions", history)).toEqual([2, 3, 5]);
    expect(findTargets("total_performance", history)).toEqual([200, 500, 1000]);
    expect(findTargets("reach_performance", history, "a")).toEqual([50, 100, 200]);
    expect(findTargets("favourite_game", history)).toEqual([1, 2, 4]);
  });
});

// [test:daily-quests/fr-005-median#1]
it("Days with 2, 3, 4 and 6 sessions", () => {
  const history = play(
    { a: [100, 100] },
    { a: [100, 100, 100], b: [900, 900, 900] },
    // Nobody played on this day, so it does not count.
    {},
    { a: [100, 100, 100, 100] },
    { b: [900, 900, 900] },
  );
  expect(findTarget("play_sessions", "medium", readHabits(history))).toBe(3);
  // The median of 9 times 100 and 6 times 900, and no mean.
  expect(findTarget("reach_performance", "medium", readHabits(history))).toBe(100);
  const { games } = readHabits(play({ a: [700, 300, 500, 400] }));
  expect(games.get("a")?.median).toBe(400);
});

// [test:daily-quests/fr-005-limits#1]
it("40 sessions a day with a performance of 1000 each", () => {
  const history = playEvenly(40, 1000);
  expect(findTargets("play_sessions", history)).toEqual([4, 6, 10]);
  expect(findTargets("total_performance", history)).toEqual([1500, 3000, 5000]);
  expect(findTargets("reach_performance", history, "a")).toEqual([500, 700, 850]);
  expect(findTargets("favourite_game", history)).toEqual([2, 4, 8]);
  expect(readHabits(history).sessionsADay).toBe(8);
});

const find = (history: readonly PlayedSession[], offered = ["c", "b", "a", "d"]) =>
  findGames(readHabits(history), offered);

// [test:daily-quests/fr-006#1]
describe("Favourite, rarely played and named game follow from the history", () => {
  it("by the number of sessions", () => {
    const history = play({ a: [1, 1, 1], b: [1, 1, 1, 1], c: [1] }, { d: [1, 1] });
    expect(find(history)).toEqual({ favourite: "b", rare: "c", familiar: ["a", "b"] });
  });

  it("with equal numbers by the last session", () => {
    const history = play({ a: [1, 1], c: [1] }, { b: [1, 1], d: [1] });
    // No game was played three times, so the favourite stands in.
    expect(find(history)).toEqual({ favourite: "b", rare: "c", familiar: ["b"] });
  });

  it("and the first by identifier among games that were never played", () => {
    expect(find(play({ a: [1] }))).toMatchObject({ favourite: "a", rare: "b" });
    expect(find([])).toEqual({ favourite: undefined, rare: "a", familiar: [] });
  });

  it("only among games on offer", () => {
    const history = play({ a: [1, 1, 1, 1], b: [1, 1, 1], c: [1, 1] });
    expect(find(history, ["b", "c"])).toEqual({ favourite: "b", rare: "c", familiar: ["b"] });
    expect(find(history, ["d"])).toEqual({ favourite: undefined, rare: undefined, familiar: [] });
  });

  it("and each familiar game is named about equally often", () => {
    const enabled = new Set<QuestKind>(["reach_performance"]);
    const history = play({ a: [500, 500, 500, 500], b: [300, 300, 300], c: [900] });
    const named = Array.from({ length: 2000 }, (_, player) =>
      chooseOne(
        describeInput({ history, enabled, accountId: `account-${player}` }),
        "medium",
        [],
        "",
      ),
    );
    const inA = named.filter((goal) => goal?.gameId === "a");
    expect(inA.every((goal) => goal?.target === 500)).toBe(true);
    expect(named.every((goal) => goal?.gameId !== "c")).toBe(true);
    expect(Math.abs(inA.length / 1000 - 1)).toBeLessThan(0.12);
  });
});

const isFirstSteps = ({ reason }: { readonly reason: string }) => reason === "first_steps";

// [test:daily-quests/fr-007-boundary#1]
it("4 and 5 settled sessions in the 14 days before", () => {
  const four = play({ a: [500, 500, 500, 500] });
  expect(chooseTrio(describeInput({ history: four })).every(isFirstSteps)).toBe(true);
  const five = play({ a: [500, 500, 500, 500, 500] });
  expect(chooseTrio(describeInput({ history: five })).some(isFirstSteps)).toBe(false);
});

// [test:daily-quests/fr-007-fallback#1]
it("The only offered game was never played, after 6 sessions of a withdrawn one", () => {
  const history = play({ gone: [400, 400, 400] }, { gone: [400, 400, 400] });
  const [easy, medium, hard] = chooseTrio(describeInput({ history, offered: ["a"] }));
  expect(new Set([easy?.kind, medium?.kind])).toEqual(
    new Set(["play_sessions", "total_performance"]),
  );
  expect([easy?.reason, medium?.reason]).toEqual(["usual_day", "usual_day"]);
  expect(hard).toEqual({
    difficulty: "hard",
    kind: "reach_performance",
    gameId: null,
    target: 500,
    reason: "first_steps",
  });
});

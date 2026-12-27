import { QUEST_KINDS } from "@knit-arcade/contracts";
import { checkProperty, timeLimit } from "@knit-arcade/properties";
import * as fc from "fast-check";
import { expect, it } from "vitest";

import { type ChoiceInput, chooseTrio, findGames, readHabits } from "./choice.ts";
import { type Goal, measureProgress } from "./rules.ts";
import { playAt } from "./test-history.ts";

const CASES = 1000;
const GAMES = Array.from({ length: 10 }, (_, index) => `game-${index}`);
/** A thousand histories of two weeks take a second alone, and much longer on a busy machine. */
const TIME_LIMIT = { timeout: timeLimit(60_000) };
const DAY_MS = 24 * 60 * 60 * 1000;

interface Generated {
  readonly accountId: string;
  /** For each of the 14 days, the sessions as the number of a game and a performance. */
  readonly days: readonly (readonly (readonly [game: number, performance: number])[])[];
  readonly offered: readonly string[];
}

/** The number of sessions is chosen first, so that days with 40 of them are no rarity. */
const describeHistories = (minPerformance: number): fc.Arbitrary<Generated> =>
  fc.record({
    accountId: fc.uuid(),
    days: fc.array(
      fc.integer({ min: 0, max: 40 }).chain((length) =>
        fc.array(
          fc.tuple(fc.nat(GAMES.length - 1), fc.integer({ min: minPerformance, max: 1000 })),
          {
            minLength: length,
            maxLength: length,
          },
        ),
      ),
      { maxLength: 14 },
    ),
    offered: fc.subarray(GAMES, { minLength: 1 }),
  });

function toInput({ accountId, days, offered }: Generated, now: Date): ChoiceInput {
  const day = now.toISOString().slice(0, 10);
  const start = Date.parse(`${day}T00:00:00.000Z`);
  const history = days.flatMap((sessions, index) =>
    sessions.map(([game, performance], minute) =>
      playAt(new Date(start - (index + 1) * DAY_MS + minute * 60_000), `game-${game}`, performance),
    ),
  );
  return { accountId, day, history, offered, enabled: new Set(QUEST_KINDS) };
}

/** The lowest and the highest target of each kind, for easy, medium and hard quests, as the specification has them. */
const LIMITS = {
  play_sessions: { easy: [2, 4], medium: [3, 6], hard: [5, 10] },
  total_performance: { easy: [200, 1500], medium: [500, 3000], hard: [1000, 5000] },
  reach_performance: { easy: [50, 500], medium: [100, 700], hard: [200, 850] },
  favourite_game: { easy: [1, 3], medium: [2, 4], hard: [4, 8] },
  rare_game: { easy: [1, 1], medium: [2, 2], hard: [3, 3] },
  different_games: { easy: [NaN, NaN], medium: [2, 2], hard: [3, 3] },
} as const;

type Roles = ReturnType<typeof findGames>;

/** The rules that a quest breaks. */
function findFaults(goal: Goal, offered: readonly string[], { favourite, rare }: Roles): string[] {
  const { kind, gameId, target, reason, difficulty } = goal;
  const [min, max] = LIMITS[kind][difficulty];
  const rules = {
    "a target within the limits":
      reason === "first_steps" || (target >= min && target <= max && Number.isInteger(target)),
    "an offered game": gameId === null || offered.includes(gameId),
    "the favourite game": kind !== "favourite_game" || gameId === favourite,
    "the rarely played game": kind !== "rare_game" || (gameId === rare && gameId !== favourite),
    "enough different games": kind !== "different_games" || offered.length >= target,
  };
  return Object.entries(rules)
    .filter(([, isKept]) => !isKept)
    .map(([rule]) => rule);
}

// [test:daily-quests/sc-001#1]
it("Every generated history gives valid quests", TIME_LIMIT, async () => {
  await checkProperty(
    "Quests follow the rules, and a second computation gives the same ones",
    { arbitrary: describeHistories(0), cases: CASES },
    (generated, clock) => {
      const input = toInput(generated, clock());
      const goals = chooseTrio(input);
      expect(goals.map(({ difficulty }) => difficulty)).toEqual(["easy", "medium", "hard"]);
      expect(goals.every(({ reason }) => reason === "first_steps")).toBe(input.history.length < 5);
      const chosen = goals.filter(({ reason }) => reason !== "first_steps");
      expect(new Set(chosen.map(({ kind }) => kind)).size).toBe(chosen.length);
      const roles = findGames(readHabits(input.history), input.offered);
      expect(goals.flatMap((goal) => findFaults(goal, input.offered, roles))).toEqual([]);
      expect(chooseTrio(toInput(generated, clock()))).toEqual(goals);
    },
  );
});

// [test:daily-quests/sc-002#1]
it("No quest needs more than 10 sessions of the usual result", TIME_LIMIT, async () => {
  await checkProperty(
    "Ten sessions of the usual result are enough",
    { arbitrary: describeHistories(100), cases: CASES },
    (generated, clock) => {
      const input = toInput(generated, clock());
      const { performance } = readHabits(input.history);
      if (input.history.length === 0) return;
      for (const goal of chooseTrio(input)) {
        if (goal.kind === "reach_performance") continue;
        const sessions = Array.from({ length: 10 }, (_, index) =>
          playAt(
            clock(),
            goal.gameId ?? input.offered[index % input.offered.length] ?? "",
            performance,
          ),
        );
        expect(measureProgress(goal, sessions).progress).toBe(goal.target);
      }
    },
  );
});

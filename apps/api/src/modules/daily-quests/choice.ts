import { createHash } from "node:crypto";

import {
  QUEST_DIFFICULTIES,
  QUEST_KINDS,
  type QuestDifficulty,
  type QuestKind,
  type QuestReason,
} from "@knit-arcade/contracts";

import { toDay } from "../../utc-day.ts";
import { FIXED_TRIO, type Goal, type PlayedSession } from "./rules.ts";

const MAX_USUAL_SESSIONS = 8;
/** With fewer sessions in the history, a player gets the fixed trio. */
const MIN_HISTORY = 5;
/** With fewer sessions in a game, its own median says too little. */
const MIN_IN_GAME = 3;

interface GameHabit {
  readonly sessions: number;
  readonly median: number;
  readonly lastPlayedAt: Date;
}

/** How somebody played lately. */
export interface Habits {
  /** The usual number of sessions on a day with at least one, or 0 without any. */
  readonly sessionsADay: number;
  /** The usual performance in all games. */
  readonly performance: number;
  readonly games: ReadonlyMap<string, GameHabit>;
}

/** The middle value, and the lower one of two. */
function median(values: readonly number[]): number {
  const sorted = values.toSorted((one, other) => one - other);
  return sorted[Math.floor((sorted.length - 1) / 2)] ?? 0;
}

export function readHabits(sessions: readonly PlayedSession[]): Habits {
  const days = Map.groupBy(sessions, ({ chargedAt }) => toDay(chargedAt));
  const games = Map.groupBy(sessions, ({ gameId }) => gameId);
  return {
    sessionsADay: Math.min(
      MAX_USUAL_SESSIONS,
      median(Array.from(days.values(), ({ length }) => length)),
    ),
    performance: median(sessions.map(({ performance }) => performance)),
    games: new Map(
      Array.from(games, ([id, played]) => [
        id,
        {
          sessions: played.length,
          median: median(played.map(({ performance }) => performance)),
          lastPlayedAt: new Date(Math.max(...played.map(({ chargedAt }) => chargedAt.getTime()))),
        },
      ]),
    ),
  };
}

interface TargetRule {
  /** Before rounding. `s` and `m` are the usual sessions and performance, and `g` the usual performance in the game. */
  readonly compute: (habit: Readonly<Record<"s" | "m" | "g", number>>) => number;
  readonly limits: readonly [min: number, max: number];
}

type Targets = Readonly<Record<QuestDifficulty, TargetRule>>;

const fixed = (target: number): TargetRule => ({ compute: () => target, limits: [target, target] });

const TARGETS: Readonly<Record<QuestKind, { readonly step: number } & Partial<Targets>>> = {
  play_sessions: {
    step: 1,
    easy: { compute: ({ s }) => s / 2, limits: [2, 4] },
    medium: { compute: ({ s }) => s, limits: [3, 6] },
    hard: { compute: ({ s }) => (3 * s) / 2, limits: [5, 10] },
  },
  total_performance: {
    step: 50,
    easy: { compute: ({ s, m }) => (s * m) / 2, limits: [200, 1500] },
    medium: { compute: ({ s, m }) => (3 * s * m) / 4, limits: [500, 3000] },
    hard: { compute: ({ s, m }) => (5 * s * m) / 4, limits: [1000, 5000] },
  },
  reach_performance: {
    step: 10,
    easy: { compute: ({ g }) => g - 150, limits: [50, 500] },
    medium: { compute: ({ g }) => g, limits: [100, 700] },
    hard: { compute: ({ g }) => g + 100, limits: [200, 850] },
  },
  favourite_game: {
    step: 1,
    easy: { compute: ({ s }) => s / 3, limits: [1, 3] },
    medium: { compute: ({ s }) => s / 2, limits: [2, 4] },
    hard: { compute: ({ s }) => s, limits: [4, 8] },
  },
  rare_game: { step: 1, easy: fixed(1), medium: fixed(2), hard: fixed(3) },
  different_games: { step: 1, medium: fixed(2), hard: fixed(3) },
};

/** The target of a kind for a player, or nothing if the kind is not used with this difficulty. */
// [impl:daily-quests/fr-005#1]
export function findTarget(
  kind: QuestKind,
  difficulty: QuestDifficulty,
  { sessionsADay: s, performance: m, games }: Habits,
  gameId: string | null = null,
): number | undefined {
  const { step, [difficulty]: rule } = TARGETS[kind];
  if (rule === undefined) return undefined;
  const game = gameId === null ? undefined : games.get(gameId);
  const g = game !== undefined && game.sessions >= MIN_IN_GAME ? game.median : m;
  const [min, max] = rule.limits;
  const rounded = Math.floor(rule.compute({ s, m, g }) / step) * step;
  return Math.min(max, Math.max(min, rounded));
}

interface GameRoles {
  readonly favourite: string | undefined;
  readonly rare: string | undefined;
  /** The games that a quest for a performance can name. */
  readonly familiar: readonly string[];
}

/** Which of the offered games are the favourite, the rarely played one, and those with a known performance. */
// [impl:daily-quests/fr-006#1]
export function findGames({ games }: Habits, offered: readonly string[]): GameRoles {
  const ranked = offered
    .map((id) => {
      const habit = games.get(id);
      return {
        id,
        sessions: habit?.sessions ?? 0,
        lastPlayedAt: habit?.lastPlayedAt.getTime() ?? 0,
      };
    })
    .toSorted(
      (one, other) =>
        one.sessions - other.sessions ||
        one.lastPlayedAt - other.lastPlayedAt ||
        (one.id < other.id ? -1 : 1),
    );
  const last = ranked.at(-1);
  const favourite = last !== undefined && last.sessions > 0 ? last.id : undefined;
  const familiar = ranked
    .filter(({ sessions }) => sessions >= MIN_IN_GAME)
    .map(({ id }) => id)
    // Their order must not depend on that of the catalog.
    .toSorted();
  return {
    favourite,
    rare: ranked.length < 2 ? undefined : ranked[0]?.id,
    familiar: familiar.length > 0 || favourite === undefined ? familiar : [favourite],
  };
}

/** Everything that a choice depends on. */
export interface ChoiceInput {
  readonly accountId: string;
  /** In UTC, such as `2027-01-04`. */
  readonly day: string;
  /** The settled sessions that were charged in the 14 days before. */
  readonly history: readonly PlayedSession[];
  /** The identifiers of the games that visitors can find now. */
  readonly offered: readonly string[];
  /** The kinds that are switched on. */
  readonly enabled: ReadonlySet<QuestKind>;
}

/** Why a quest is chosen anew. It makes the chance another one. */
type Occasion = "" | "replace-" | "exchange-";

const REASONS: Readonly<Record<QuestKind, QuestReason>> = {
  play_sessions: "usual_day",
  total_performance: "usual_day",
  reach_performance: "usual_result",
  favourite_game: "favourite_game",
  rare_game: "rarely_played",
  different_games: "variety",
};

/** The three quests of a new day. The same input always gives the same ones. */
// [impl:daily-quests/fr-003#1]
export function chooseTrio(input: ChoiceInput): Goal[] {
  if (input.history.length < MIN_HISTORY) {
    return QUEST_DIFFICULTIES.map((difficulty) => FIXED_TRIO[difficulty]);
  }
  const goals: Goal[] = [];
  for (const difficulty of QUEST_DIFFICULTIES) {
    const used = goals.map(({ kind }) => kind);
    goals.push(chooseOne(input, difficulty, used, "") ?? FIXED_TRIO[difficulty]);
  }
  return goals;
}

/** A quest of a kind that is not used yet, or nothing if no kind is possible. */
// [impl:daily-quests/fr-004#1]
export function chooseOne(
  { accountId, day, history, offered, enabled }: ChoiceInput,
  difficulty: QuestDifficulty,
  used: readonly QuestKind[],
  occasion: Occasion,
): Goal | undefined {
  const habits = readHabits(history);
  const { favourite, rare, familiar } = findGames(habits, offered);
  const pick = <Value>(values: readonly Value[], purpose: "kind" | "game"): Value | undefined =>
    values[draw(`${accountId}|${day}|${difficulty}|${occasion}${purpose}`, values.length)];

  const isPossible = (kind: QuestKind): boolean => {
    if (kind === "reach_performance" || kind === "favourite_game") return favourite !== undefined;
    if (kind === "rare_game") return rare !== undefined;
    if (kind === "different_games") {
      return offered.length >= (findTarget(kind, difficulty, habits) ?? Infinity);
    }
    return true;
  };
  const kind = pick(
    QUEST_KINDS.filter((each) => enabled.has(each) && !used.includes(each) && isPossible(each)),
    "kind",
  );
  if (kind === undefined) return undefined;

  const games: Partial<Record<QuestKind, string | undefined>> = {
    favourite_game: favourite,
    rare_game: rare,
    reach_performance: pick(familiar, "game"),
  };
  const gameId = games[kind] ?? null;
  const target = findTarget(kind, difficulty, habits, gameId);
  if (target === undefined) throw new Error(`There is no target for ${difficulty} ${kind}`);
  return { difficulty, kind, gameId, target, reason: REASONS[kind] };
}

/** A number below `count` that follows from the text. Nobody can influence it, and it can be computed again at any time. */
function draw(text: string, count: number): number {
  return createHash("sha256").update(text).digest().readUIntBE(0, 6) % count;
}

import {
  QUEST_DIFFICULTIES,
  type QuestDifficulty,
  type QuestKind,
  type QuestReason,
} from "@knit-arcade/contracts";

import type { SettledSession } from "../game-sessions/index.ts";

export type PlayedSession = Pick<
  SettledSession,
  "gameSessionId" | "gameId" | "performance" | "chargedAt"
>;

/** What a quest asks for. */
export interface Goal {
  readonly difficulty: QuestDifficulty;
  readonly kind: QuestKind;
  /** Null for a goal that counts every game. */
  readonly gameId: string | null;
  readonly target: number;
  readonly reason: QuestReason;
}

/** In stitches. The XP come from progression, and are the same for every quest. */
// [impl:daily-quests/fr-012#1]
export const QUEST_STITCHES: Readonly<Record<QuestDifficulty, number>> = {
  easy: 60,
  medium: 90,
  hard: 150,
};

/** What a player gets who has hardly played, and what stands in for a difficulty without a possible kind. */
// [impl:daily-quests/fr-007#1]
export const FIXED_TRIO: Readonly<Record<QuestDifficulty, Goal>> = {
  easy: describeFirstSteps("easy", "play_sessions", 2),
  medium: describeFirstSteps("medium", "total_performance", 1000),
  hard: describeFirstSteps("hard", "reach_performance", 500),
};

function describeFirstSteps(difficulty: QuestDifficulty, kind: QuestKind, target: number): Goal {
  return { difficulty, kind, gameId: null, target, reason: "first_steps" };
}

/** Sorts easy before medium and hard. */
export const byDifficulty = (
  one: Pick<Goal, "difficulty">,
  other: Pick<Goal, "difficulty">,
): number =>
  QUEST_DIFFICULTIES.indexOf(one.difficulty) - QUEST_DIFFICULTIES.indexOf(other.difficulty);

interface Progress {
  /** Never more than the target. */
  readonly progress: number;
  /** The session with which the target was reached. */
  readonly completedBy: PlayedSession | undefined;
}

/**
 * How far these sessions lead, which have to be in the order of their charges. It is computed from all of them each time, so a repeated or a
 * late report cannot change it.
 */
// [impl:daily-quests/fr-011#1]
export function measureProgress(
  { kind, gameId, target }: Pick<Goal, "kind" | "gameId" | "target">,
  sessions: readonly PlayedSession[],
): Progress {
  const games = new Set<string>();
  let reached = 0;
  for (const session of sessions) {
    if (gameId !== null && session.gameId !== gameId) continue;
    games.add(session.gameId);
    if (kind === "total_performance") reached += session.performance;
    else if (kind === "reach_performance") reached = Math.max(reached, session.performance);
    else if (kind === "different_games") reached = games.size;
    else reached += 1;
    if (reached >= target) return { progress: target, completedBy: session };
  }
  return { progress: reached, completedBy: undefined };
}

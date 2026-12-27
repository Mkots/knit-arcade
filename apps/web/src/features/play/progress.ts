import type { AchievementList, Quests } from "@knit-arcade/contracts";
import { type Answer, type GameSession, refuse, succeed } from "@knit-arcade/game-host";
import type { MethodResults } from "@knit-arcade/game-protocol";
import type { QueryClient } from "@tanstack/react-query";

import { achievementsQuery } from "../achievements/achievement-queries.ts";
import { questsQuery } from "../daily-quests/queries.ts";
import { describeQuest } from "../daily-quests/quest-text.ts";
import { PlatformError } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import { nextNewsMs } from "./result-schedule.ts";

type Progress = MethodResults["progress.list"];

interface GameProgressOptions {
  readonly gameId: string;
  readonly language: Language;
  readonly queryClient: QueryClient;
}

export interface GameProgress {
  /** Answers the game. */
  readonly list: () => Promise<Answer<Progress>>;
  /**
   * Reads the lists a few times after a settlement, and tells the game when they changed. Another settlement starts the times again.
   * The next session of the same frame does not end them.
   */
  readonly follow: (send: GameSession["send"]) => void;
  readonly stop: () => void;
}

/** The quests and achievements of the player for one game. The game can only read them. */
// [impl:game-integration/fr-016#1]
export function createGameProgress(options: GameProgressOptions): GameProgress {
  /** What the game knows, to compare it with what comes later. */
  let known: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Rises with each start and stop, because a question can still be open then. */
  let round = 0;

  const list: GameProgress["list"] = async () => {
    try {
      const progress = await readProgress(options);
      known = JSON.stringify(progress);
      return succeed(progress);
    } catch (error) {
      if (!(error instanceof PlatformError)) throw error;
      const code = error.code === "sign_in_required" ? error.code : "unavailable";
      return refuse(code, "Quests and achievements are not available");
    }
  };

  const stop = (): void => {
    round += 1;
    clearTimeout(timer);
  };

  const follow: GameProgress["follow"] = (send) => {
    stop();
    const startedIn = round;
    const settledAt = Date.now();
    const tell = async (): Promise<void> => {
      try {
        const progress = await readProgress(options);
        const read = JSON.stringify(progress);
        if (startedIn !== round) return;
        if (read !== known) send("progress.updated", progress);
        known = read;
      } catch (error) {
        // The next time may bring an answer, and the game can always ask.
        if (!(error instanceof PlatformError)) reportError(error);
      }
      if (startedIn === round) wait();
    };
    const wait = (): void => {
      const next = nextNewsMs(Date.now() - settledAt);
      if (next !== undefined) timer = setTimeout(() => void tell(), next);
    };
    wait();
  };

  return { list, follow, stop };
}

async function readProgress({
  gameId,
  language,
  queryClient,
}: GameProgressOptions): Promise<Progress> {
  const [{ quests }, { achievements }] = await Promise.all([
    queryClient.fetchQuery({ ...questsQuery(language), staleTime: 0 }),
    queryClient.fetchQuery({ ...achievementsQuery(language), staleTime: 0 }),
  ]);
  return {
    quests: describeQuests(quests, gameId, language),
    achievements: describeAchievements(achievements, gameId, Date.now()),
  };
}

/** Those of this game, and those that any game advances. */
export const describeQuests = (
  quests: Quests["quests"],
  gameId: string,
  language: Language,
): Progress["quests"] =>
  quests
    .filter(({ game }) => game === null || game.id === gameId)
    .map((quest) => ({
      text: describeQuest(quest, language),
      progress: quest.progress,
      target: quest.target,
      completed: quest.state === "completed",
    }));

/** The same for achievements. One that ended or has not started yet cannot be advanced. */
export const describeAchievements = (
  achievements: AchievementList["achievements"],
  gameId: string,
  now: number,
): Progress["achievements"] =>
  achievements.flatMap(({ state, countsFrom, value, tiers, title, description, ...entry }) => {
    const isOpen = state === "open" && Date.parse(countsFrom) <= now;
    const fits = entry.gameId === null || entry.gameId === gameId;
    // Only a guest has no value, and the quests are refused for a guest.
    if (!isOpen || !fits || value === null) return [];
    const next = tiers.find(({ unlockedAt }) => unlockedAt === null);
    const reached = tiers.findLast(({ unlockedAt }) => unlockedAt !== null);
    return [
      {
        title,
        description,
        tier: reached?.tier ?? "none",
        progress: value,
        target: next?.threshold ?? null,
        completed: next === undefined,
      },
    ];
  });

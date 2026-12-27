import {
  questReplacementSchema,
  type QuestReplacement,
  type Quests,
  questsSchema,
} from "@knit-arcade/contracts";
import type { Locator, Page } from "@playwright/test";

export const QUESTS = "**/api/v1/quests?*";
export const REPLACE = "**/api/v1/quests/*/replace?*";

const TRIO = [
  {
    id: "7d0c5a0e-6f0f-4d43-9e0b-0d2f1c7f3a01",
    difficulty: "easy",
    kind: "rare_game",
    text: "Give {game} a try, {target} times",
    game: { id: "dungeon-run", title: "Dungeon Run" },
    target: 1,
    progress: 1,
    state: "completed",
    reason: "rarely_played",
    reward: { stitches: 60, xp: 50 },
    completedAt: "2027-01-10T08:00:00.000Z",
  },
  {
    id: "7d0c5a0e-6f0f-4d43-9e0b-0d2f1c7f3a02",
    difficulty: "medium",
    kind: "total_performance",
    text: "Collect a performance of {target} in all games together",
    game: null,
    target: 1550,
    progress: 720,
    state: "open",
    reason: "usual_day",
    reward: { stitches: 90, xp: 50 },
    completedAt: null,
  },
  {
    id: "7d0c5a0e-6f0f-4d43-9e0b-0d2f1c7f3a03",
    difficulty: "hard",
    kind: "reach_performance",
    text: "Reach a performance of {target} in {game}",
    game: { id: "meteor-rush", title: "Meteor Rush" },
    target: 660,
    progress: 0,
    state: "open",
    reason: "usual_result",
    reward: { stitches: 150, xp: 50 },
    completedAt: null,
  },
];

/** The second quest as the page shows it. */
export const MEDIUM = "Collect a performance of 1,550 in all games together";

/** An answer of the platform for the morning of January 10. The contract checks it, so it cannot drift. */
export const describeQuests = (change: Partial<Quests> = {}): Quests =>
  questsSchema.strict().parse({
    day: "2027-01-10",
    endsAt: "2027-01-11T00:00:00.000Z",
    serverTime: "2027-01-10T09:30:00.000Z",
    replacementAvailable: true,
    quests: TRIO.map((quest) => ({ ...quest, day: "2027-01-10" })),
    ...change,
  });

/** Another medium quest in the place of the one with this identifier. */
export function describeReplacement(replacedQuestId: string): QuestReplacement {
  const quest = {
    ...TRIO[1],
    id: "7d0c5a0e-6f0f-4d43-9e0b-0d2f1c7f3a04",
    day: "2027-01-10",
    kind: "play_sessions",
    text: "Finish paid games, {target} in total",
    target: 4,
    progress: 0,
  };
  return questReplacementSchema.strict().parse({ replacedQuestId, quest });
}

/** Answers in place of the platform with whatever the function returns at the time of the request. */
export async function answerQuests(page: Page, read: () => Quests): Promise<void> {
  await page.route(QUESTS, (route) => route.fulfill({ json: read() }));
}

export const quests = (page: Page): Locator => page.getByRole("region", { name: "Daily quests" });

export const questCard = (page: Page, name: string): Locator =>
  quests(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { level: 3, name, exact: true }) });

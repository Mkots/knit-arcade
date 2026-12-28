import { expect, test } from "@knit-arcade/browser/player";
import { PLAYABLE } from "@knit-arcade/browser/registry";
import { achievementListSchema } from "@knit-arcade/contracts";
import type { Page } from "@playwright/test";

import {
  beReady,
  gameIn,
  openWithChoice,
  standInForGameServer,
  standInForPlatform,
} from "./play-stand-ins.ts";
import { answerQuests, describeQuests, MEDIUM } from "./quests.ts";

const TIERS = [
  { tier: "bronze", threshold: 10 },
  { tier: "silver", threshold: 100 },
  { tier: "gold", threshold: 500 },
];

/** An open achievement after nine sessions, or with bronze after the tenth. */
const describeAchievement = (title: string, gameId: string | null, value: number) => ({
  id: "0190f3c2-7b1e-7cc0-8a55-3f1a5d1e0001",
  state: "open",
  title,
  description: `The description of ${title}.`,
  picture: null,
  metric: "settled_sessions",
  gameId,
  minimumPerformance: null,
  period: { kind: "permanent" },
  countsFrom: "2026-12-01T00:00:00.000Z",
  value,
  tiers: TIERS.map(({ tier, threshold }) => ({
    tier,
    threshold,
    reward: { stitches: 100, loyaltyBoosters: 0, xp: 100 },
    unlockedAt: value >= threshold ? "2026-12-27T12:00:00.000Z" : null,
  })),
});

/** The first quest and the first achievement belong to another game. */
async function answerProgress(page: Page, read: () => { quest: number; sessions: number }) {
  await answerQuests(page, () => {
    const today = describeQuests();
    for (const quest of today.quests) if (quest.game === null) quest.progress = read().quest;
    return today;
  });
  await page.route("**/api/v1/achievements?*", (route) =>
    route.fulfill({
      json: achievementListSchema.parse({
        achievements: [
          describeAchievement("Elsewhere", "meteor-rush", 3),
          describeAchievement("Sandy", PLAYABLE, read().sessions),
          describeAchievement("Everywhere", null, read().sessions),
        ],
      }),
    }),
  );
}

const describeLists = (quest: number, sessions: number) => ({
  quests: [{ text: MEDIUM, progress: quest, target: 1550, completed: false }],
  achievements: ["Sandy", "Everywhere"].map((title) => ({
    title,
    description: `The description of ${title}.`,
    tier: sessions >= 10 ? "bronze" : "none",
    progress: sessions,
    target: sessions >= 10 ? 100 : 10,
    completed: false,
  })),
});

// [test:game-integration/fr-016#1]
test("A game shows quests and achievements that belong to it", async ({ page }) => {
  let reached = { quest: 720, sessions: 9 };
  await standInForGameServer(page);
  const platform = await standInForPlatform(page);
  await answerProgress(page, () => reached);
  await openWithChoice(page);
  await beReady(page);
  const game = gameIn(page);
  await game.getByRole("button", { name: "List the progress" }).click();
  await expect(game.getByLabel("Answer to List the progress")).toHaveText(
    JSON.stringify(describeLists(720, 9)),
  );

  await game.getByRole("button", { name: "Leave the session" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Your result" })).toBeVisible();
  const updated = game.getByLabel("Updated progress");
  await expect(updated).toBeEmpty();
  const { session } = platform;
  if (session === undefined) throw new Error("No session was started");
  platform.session = {
    ...session,
    state: "settled",
    startedAt: "2026-12-27T12:00:01.000Z",
    endedAt: "2026-12-27T12:02:01.000Z",
    result: {
      outcome: "abandoned",
      score: 120,
      performance: 300,
      durationMs: 120_000,
      spend: 10,
      payout: 25,
      returned: 0,
    },
    effects: { loyalty: null, progression: null, tournament: null },
  };
  reached = { quest: 1020, sessions: 10 };
  // Nobody asks in the game. The limit counts from the settlement.
  await expect(updated).toHaveText(JSON.stringify(describeLists(1020, 10)), { timeout: 10_000 });
});

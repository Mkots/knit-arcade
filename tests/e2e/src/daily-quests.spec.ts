import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { calm, disturb } from "@knit-arcade/browser/api-proxy";
import { storePastSession } from "@knit-arcade/browser/past-sessions";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { open, readOverflow, showEverything } from "@knit-arcade/browser/shell";
import type { Page } from "@playwright/test";

import {
  beReady,
  gameIn,
  openWithChoice,
  standInForGameServer,
  standInForPlatform,
} from "./play-stand-ins.ts";
import { answerQuests, describeQuests, MEDIUM, questCard, QUESTS, quests } from "./quests.ts";
import { answerCalendar, describeCalendar, goToRewards } from "./rewards.ts";

const HARD = "Reach a performance of 500 in one game of your choice";

async function expectAccessible(page: Page): Promise<void> {
  await showEverything(page);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    expect(await findAccessibilityViolations(page)).toEqual([]);
  }
}

test.afterEach(calm);

// [test:daily-quests/fr-017-page#1]
test.describe("The quests on the page of rewards", () => {
  test("A player reads the quests on the page of rewards", async ({ page }) => {
    const email = await registerPlayer(page);
    await storePastSession(email, { chargedAt: new Date() });
    await open(page, "/rewards");
    const easy = questCard(page, "Finish paid games, 2 in total");
    await expect(easy).toContainText("Easy");
    await expect(easy).toContainText("1 of 2");
    await expect(easy).toContainText("Reward: 60 stitches and 50 XP");
    await expect(easy).toContainText("A good start until the arcade knows how you play.");
    await expect(easy.getByRole("progressbar")).toHaveAttribute("value", "1");
    await expect(
      questCard(page, "Collect a performance of 1,000 in all games together"),
    ).toContainText("720 of 1,000");
    await expect(questCard(page, HARD)).toContainText("Completed, and the reward is yours");
    await expect(quests(page)).toContainText(/New quests in \d+ (hr|min)/);
    await expect(quests(page)).toContainText("You can replace one of them today.");
    // Two unfinished quests can be replaced, and the completed one cannot.
    await expect(quests(page).getByRole("button")).toHaveCount(2);
    await expect(page.getByRole("banner")).toContainText("150 stitches");

    // The server knows everything already, so it is there without scripts.
    const answer = await page.request.get("/rewards");
    expect(answer.headers()["cache-control"]).toBe("private, no-store");
    expect(await answer.text()).toContain("720 of 1,000");
  });

  test("Personal quests say why they were chosen, and new ones come at the end of the day", async ({
    page,
  }) => {
    await registerPlayer(page);
    let answer = describeQuests({ serverTime: "2027-01-10T23:59:58.500Z" });
    await answerQuests(page, () => answer);
    await goToRewards(page);
    await expect(questCard(page, "Give Dungeon Run a try, 1 times")).toContainText(
      "Chosen because you have hardly played this game lately.",
    );
    await expect(questCard(page, "Reach a performance of 660 in Meteor Rush")).toContainText(
      "Chosen because it is close to your usual result.",
    );
    answer = describeQuests({
      day: "2027-01-11",
      endsAt: "2027-01-12T00:00:00.000Z",
      serverTime: "2027-01-11T00:00:00.100Z",
      quests: [],
    });
    await expect(quests(page)).toContainText("No game is offered at the moment");
  });

  test("The section says that it cannot be reached, and offers another try", async ({ page }) => {
    await registerPlayer(page);
    await disturb("/v1/quests", "fail");
    await open(page, "/rewards");
    await expect(quests(page)).toContainText("The arcade cannot reach this part at the moment.");
    await calm();
    await quests(page).getByRole("button", { name: "Try again" }).click();
    await expect(questCard(page, HARD)).toBeVisible();
  });

  test("The quests fit a phone without scrolling sideways", async ({ page }) => {
    await registerPlayer(page);
    await answerQuests(page, describeQuests);
    await answerCalendar(page, describeCalendar);
    await page.setViewportSize({ width: 320, height: 8000 });
    await goToRewards(page);
    await expect(questCard(page, MEDIUM)).toBeVisible();
    expect(await readOverflow(page)).toBe(0);
    for (const button of await quests(page).getByRole("button").all()) {
      const box = await button.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    await quests(page).getByRole("button").first().click();
    await expect(page.getByRole("dialog", { name: "Replace this quest?" })).toBeInViewport({
      ratio: 1,
    });
    expect(await readOverflow(page)).toBe(0);
    await page.keyboard.press("Escape");
    await expectAccessible(page);
  });
});

// [test:daily-quests/fr-017-page-loading#1]
test("The section waits for its data and then shows it", async ({ page }) => {
  await registerPlayer(page);
  await disturb("/v1/quests", "wait");
  const release = Promise.withResolvers<void>();
  await page.route(QUESTS, async (route) => {
    await release.promise;
    await route.fulfill({ json: describeQuests() });
  });
  await page.goto("/rewards");
  await expect(quests(page).locator('[aria-busy="true"]')).toContainText("Loading…");
  // The rest of the page works meanwhile.
  await expect(page.getByRole("button", { name: /^Claim / })).toBeVisible();
  release.resolve();
  await expect(questCard(page, MEDIUM)).toContainText("720 of 1,550");
  await expect(quests(page).locator('[aria-busy="true"]')).toHaveCount(0);
});

// [test:daily-quests/fr-017-page-guest#1]
test("A guest sees an explanation and a way to sign in", async ({ page }) => {
  let isAsked = false;
  await page.route(QUESTS, async (route) => {
    isAsked = true;
    await route.continue();
  });
  await open(page, "/rewards");
  await expect(quests(page)).toContainText("With an account you also get three quests a day");
  await expect(quests(page).getByRole("progressbar")).toHaveCount(0);
  const main = page.getByRole("main");
  for (const name of ["Sign in", "Create an account"]) {
    await expect(main.getByRole("link", { name })).toHaveAttribute("href", /\?to=/);
  }
  expect(isAsked).toBe(false);
});

// [test:daily-quests/fr-018-late#1]
test("The settlement is processed 12 seconds after it was stored", async ({ page }) => {
  await registerPlayer(page);
  const platform = await standInForPlatform(page);
  await standInForGameServer(page);
  const questions: string[] = [];
  let answer = describeQuests({ quests: [] });
  await page.route(QUESTS, async (route) => {
    const id = new URL(route.request().url()).searchParams.get("gameSessionId");
    if (id !== null) questions.push(id);
    await route.fulfill({ json: answer });
  });
  await page.clock.install();
  await openWithChoice(page);
  await beReady(page);
  if (platform.session === undefined) throw new Error("Nothing was charged");
  const { id } = platform.session;
  platform.session = {
    ...platform.session,
    state: "settled",
    manifest: null,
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
  await gameIn(page).getByRole("button", { name: "Leave the session" }).click();
  const result = page.locator("section", {
    has: page.getByRole("heading", { name: "Your result" }),
  });
  await expect(result).toContainText("Won25 beads");
  for (const count of [1, 2, 3, 4, 5]) {
    await expect(async () => {
      await page.clock.fastForward(500);
      expect(questions.length).toBeGreaterThanOrEqual(count);
    }).toPass({ intervals: [50] });
  }
  // The news come too late for this result, and the page does not ask for ever.
  answer = describeQuests();
  await page.clock.fastForward(60_000);
  expect(questions).toEqual([id, id, id, id, id]);
  await expect(result).not.toContainText("Quest completed");
  await expect(result).toContainText("Won25 beads");

  // A small screen has no navigation beside a game, so the way leads through the lobby.
  await page.getByRole("banner").getByRole("link", { name: "Knit Arcade" }).click();
  await goToRewards(page);
  await expect(questCard(page, "Give Dungeon Run a try, 1 times")).toContainText(
    "Completed, and the reward is yours",
  );
});

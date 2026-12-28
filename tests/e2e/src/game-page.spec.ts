import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { registerGame } from "@knit-arcade/browser/registry";
import { open } from "@knit-arcade/browser/shell";
import type { Locator, Page } from "@playwright/test";

import {
  answerAchievements,
  answerEmptySections,
  answerPlayer,
  answerRanking,
  answerTournaments,
  ranking,
} from "./game-stand-ins.ts";

const GAME = "/games/yarn-chase";
const region = (page: Page, name: string): Locator =>
  page.getByRole("region", { name, exact: true });
const RANKING = "Best scores of this season";
const TOURNAMENTS = "Tournaments with this game";

test.describe("Without scripts and pictures", () => {
  test.use({ javaScriptEnabled: false });

  // [test:game-catalog/fr-011#1]
  test("A guest reads the page of a game without scripts and pictures", async ({ page }) => {
    await page.route("**/media/**", (route) => route.abort());
    const response = await page.goto(GAME);
    expect(response?.headers()["cache-control"]).toBe("public, max-age=60");
    const main = page.locator("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText("Yarn Chase");
    await expect(main).toContainText("The short description of Yarn Chase.");
    // An empty line starts a paragraph.
    await expect(main.getByText("A ball of yarn runs away.", { exact: true })).toBeVisible();
    await expect(main.getByText("Catch it before the cat does.", { exact: true })).toBeVisible();
    await expect(region(page, "How to play")).toContainText("Move with the arrow keys.");
    await expect(region(page, "How to play")).toContainText("Keyboard, Touch");
    await expect(main.getByRole("link", { name: "Arcade" })).toHaveAttribute(
      "href",
      "/games?category=arcade",
    );
    await expect(main.getByRole("img", { name: "A ball of yarn runs away" })).toHaveCount(2);
    await expect(region(page, "Play").getByRole("link", { name: /demo/ })).toBeVisible();
  });
});

test("An unknown game has no page", async ({ page }) => {
  const response = await page.goto("/games/never-heard-of-it");
  expect(response?.status()).toBe(404);
  await expect(page.locator("main")).toContainText("There is nothing at this address.");
});

test("The page of a hidden game offers no start, except for the way back to an open session", async ({
  page,
}) => {
  const response = await page.goto("/games/old-scarf");
  expect(response?.status()).toBe(200);
  const main = page.locator("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Old Scarf");
  await expect(main).toContainText("This game is not available at the moment.");
  await expect(main.getByRole("link")).toHaveText(["Look at the other games"]);

  await registerPlayer(page);
  await answerPlayer(page, { beads: 0, openGame: { id: "yarn-chase", title: "Yarn Chase" } });
  await open(page, "/games/old-scarf");
  await expect(main.getByRole("link")).toHaveText(["Look at the other games"]);
  await answerPlayer(page, { beads: 0, openGame: { id: "old-scarf", title: "Old Scarf" } });
  await open(page, "/games/old-scarf");
  await main.getByRole("link", { name: "Return to the session" }).click();
  await expect(page).toHaveURL("/play/old-scarf");
});

test("A demo of a hidden game does not open, also if it is still in the file", async ({ page }) => {
  await registerGame("old-scarf");
  await page.goto("/play/old-scarf");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Old Scarf");
  await expect(page.locator("main")).toContainText("This game is not available at the moment.");
  await expect(page.locator("iframe")).toHaveCount(0);
});

// [test:game-catalog/fr-015#1]
test("A player sees ranking, own progress in achievements and running tournaments", async ({
  page,
}) => {
  await answerRanking(page, "yarn-chase", ranking(10));
  await answerAchievements(page, ["Fast Fingers", "Long Thread"], 37);
  const questions = await answerTournaments(page, [
    { name: "Ends first", endsInMinutes: 10 },
    { name: "Ends later", endsInMinutes: 60 },
  ]);
  await open(page, GAME);
  const places = region(page, RANKING).getByRole("row");
  // The first one has the names of the columns.
  await expect(places).toHaveCount(11);
  await expect(places.nth(1).getByRole("cell")).toHaveText(["1", "5,000"]);
  await expect(places.nth(1).getByRole("rowheader")).toHaveText("MossyOtter1000");
  await expect(places.nth(2)).toContainText("You");

  const achievements = region(page, "Achievements");
  await expect(achievements.getByRole("heading", { level: 3 })).toHaveText([
    "Fast Fingers",
    "Long Thread",
  ]);
  await expect(achievements).toContainText("Bronze 10, unlocked");
  await expect(achievements.getByText("37 of 100")).toHaveCount(2);

  await expect(region(page, TOURNAMENTS).getByRole("listitem")).toHaveText([/first/, /later/]);
  expect(Object.fromEntries(questions[0] ?? [])).toEqual({
    state: "running",
    gameId: "yarn-chase",
    limit: "3",
    locale: "en",
  });
});

// [test:game-catalog/fr-015-empty#1]
test("A game has no scores, no achievements and no tournament", async ({ page }) => {
  await answerEmptySections(page, "yarn-chase");
  await open(page, GAME);
  await expect(region(page, RANKING)).toContainText("Nobody has a score in this season yet.");
  await expect(region(page, "Achievements")).toContainText("This game has no achievements.");
  await expect(region(page, TOURNAMENTS)).toHaveCount(0);
});

// [test:game-catalog/fr-015-closing#1]
test("A tournament that has ended is not on the page", async ({ page }) => {
  await answerEmptySections(page, "yarn-chase");
  await answerTournaments(page, [
    { name: "Is over", endsInMinutes: -1 },
    { name: "Still runs", endsInMinutes: 60 },
  ]);
  await open(page, GAME);
  await expect(region(page, TOURNAMENTS).getByRole("listitem")).toHaveText([/Still runs/]);
  await answerTournaments(page, [{ name: "Is over", endsInMinutes: -1 }]);
  await open(page, GAME);
  await expect(region(page, "Achievements")).toContainText("This game has no achievements.");
  await expect(region(page, TOURNAMENTS)).toHaveCount(0);
});

// [test:game-catalog/fr-016-loading#1]
test("The ranking is still loading while the description is read", async ({ page }) => {
  await answerEmptySections(page, "yarn-chase");
  const release = Promise.withResolvers<void>();
  await answerRanking(page, "yarn-chase", async (route) => {
    await release.promise;
    await ranking(3)(route);
  });
  await open(page, GAME);
  // Nothing waits for it.
  await expect(region(page, "Achievements")).toContainText("This game has no achievements.");
  await expect(page.getByText("Catch it before the cat does.")).toBeVisible();
  await expect(region(page, "Play").getByRole("link", { name: /demo/ })).toBeVisible();
  await expect(region(page, RANKING)).toContainText("Loading");
  release.resolve();
  await expect(region(page, RANKING).getByRole("row")).toHaveCount(4);
});

// [test:game-catalog/fr-016#1]
test("The ranking does not answer for 10 seconds, and only its section says so", async ({
  page,
}) => {
  await page.clock.install({ time: Date.now() });
  await answerEmptySections(page, "yarn-chase");
  await answerRanking(page, "yarn-chase", () => new Promise(() => {}));
  await open(page, GAME);
  await expect(region(page, RANKING)).toContainText("Loading");

  await page.clock.runFor(10_000);
  const retry = region(page, RANKING).getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await expect(page.locator("main").getByRole("button", { name: "Try again" })).toHaveCount(1);
  await answerRanking(page, "yarn-chase", ranking(3));
  await retry.click();
  await expect(region(page, RANKING).getByRole("row")).toHaveCount(4);
});

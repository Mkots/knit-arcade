import { OWN_WEB } from "@knit-arcade/browser/addresses";
import { showPictures } from "@knit-arcade/browser/games";
import { open } from "@knit-arcade/browser/shell";
import { expect, type Locator, type Page, test } from "@playwright/test";

import { startOwnWeb } from "./own-web.ts";

const main = (page: Page): Locator => page.locator("main");
const filter = (page: Page): Locator => page.getByRole("navigation", { name: "Categories" });
const card = (page: Page, title: string): Locator =>
  main(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: title }) });
const chosen = (page: Page): Locator => filter(page).locator("[aria-current=page]");

test("The catalog shows each game with its category and leads to its page", async ({ page }) => {
  const response = await page.goto("/games");
  expect(response?.headers()["cache-control"]).toBe("public, max-age=60");
  expect(response?.headers()["vary"]).toContain("Cookie");
  await expect(card(page, "Yarn Chase")).toContainText("The short description of Yarn Chase.");
  await expect(card(page, "Yarn Chase")).toContainText("Arcade");
  await expect(card(page, "Yarn Chase").getByAltText("A ball of yarn runs away")).toBeAttached();
  await expect(main(page).getByText("Old Scarf")).toHaveCount(0);
  await card(page, "Button Pairs").getByRole("link").click();
  await expect(page).toHaveURL("/games/button-pairs");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Button Pairs");
});

// [test:game-catalog/fr-009-empty#1]
test("There is no published game", async ({ page }) => {
  await using web = await startOwnWeb(undefined);
  web.answer({ "/v1/games": { games: [], categories: [] } });
  await page.goto(`${OWN_WEB}/games`);
  await expect(main(page)).toContainText("There are no games yet.");
  await expect(filter(page)).toHaveCount(0);
  await expect(main(page).getByRole("listitem")).toHaveCount(0);
});

// [test:game-catalog/fr-010#1]
test("A visitor chooses a category and shares the address", async ({ page, context }) => {
  await open(page, "/games");
  // Only categories with a published game, in the order of the administrators.
  await expect(filter(page).getByRole("link")).toHaveText(["All games", "Arcade", "Puzzles"]);
  await expect(chosen(page)).toHaveText("All games");
  await filter(page).getByRole("link", { name: "Puzzles" }).click();
  await expect(page).toHaveURL("/games?category=puzzles");
  await expect(chosen(page)).toHaveText("Puzzles");
  await expect(card(page, "Button Pairs")).toBeVisible();
  await expect(card(page, "Yarn Chase")).toHaveCount(0);

  const other = await context.newPage();
  await other.goto(page.url());
  await expect(card(other, "Button Pairs")).toBeVisible();
  await expect(card(other, "Yarn Chase")).toHaveCount(0);

  await filter(page).getByRole("link", { name: "All games" }).click();
  await expect(page).toHaveURL("/games");
  await expect(card(page, "Yarn Chase")).toBeVisible();
});

test.describe("Without scripts", () => {
  test.use({ javaScriptEnabled: false });

  // [test:game-catalog/fr-010-scripts#1]
  test("The filter works while scripts are switched off", async ({ page }) => {
    await page.goto("/games");
    await filter(page).getByRole("link", { name: "Puzzles" }).click();
    await expect(card(page, "Button Pairs")).toBeVisible();
    await expect(card(page, "Yarn Chase")).toHaveCount(0);
    await expect(chosen(page)).toHaveText("Puzzles");
    await filter(page).getByRole("link", { name: "All games" }).click();
    await expect(card(page, "Yarn Chase")).toBeVisible();
  });
});

// [test:game-catalog/fr-010-unknown#1]
test("The address names a category that does not exist", async ({ page }) => {
  // One without a game is unknown to visitors as well.
  for (const category of ["dragons", "empty", ""]) {
    await page.goto(`/games?category=${category}`);
    await expect(card(page, "Yarn Chase")).toBeVisible();
    await expect(card(page, "Button Pairs")).toBeVisible();
    await expect(chosen(page)).toHaveCount(0);
  }
});

const cover = (page: Page): Locator => card(page, "Yarn Chase").locator("img");

/** How far the cover is from its place, and whether its frame is still full. */
const readCover = (page: Page) =>
  cover(page).evaluate((element) => {
    const picture = element.getBoundingClientRect();
    // The element that chooses the file has no box of its own.
    const frame = (element.closest("picture") ?? element).parentElement;
    if (frame === null) throw new Error("The cover has no frame");
    const { top, bottom } = frame.getBoundingClientRect();
    return {
      way: new DOMMatrix(getComputedStyle(element).transform).f,
      fillsFrame: picture.top <= top && picture.bottom >= bottom,
    };
  });

// [test:game-catalog/fr-009-motion#1]
test.describe("A visitor with reduced motion points at a card", () => {
  test("and its cover stands still, which otherwise moves inside of its frame", async ({
    page,
    isMobile,
  }) => {
    await showPictures(page);
    await open(page, "/games");
    expect(await readCover(page)).toEqual({ way: 0, fillsFrame: true });
    // A finger does not point at anything.
    if (!isMobile) {
      await card(page, "Yarn Chase").hover();
      await expect.poll(async () => (await readCover(page)).way).toBeLessThan(-4);
      await expectSmallWay(page);
      await page.mouse.move(0, 0);
      await expect.poll(async () => (await readCover(page)).way).toBe(0);
    }
    await focusCard(page);
    await expect.poll(async () => (await readCover(page)).way).toBeLessThan(-4);
    await expectSmallWay(page);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await expectStillness(page);
  });

  test("with the setting of the arcade", async ({ page }) => {
    await showPictures(page);
    await open(page, "/settings");
    await page.getByRole("radio", { name: "Reduced" }).check();
    await open(page, "/games");
    await focusCard(page);
    await expectStillness(page);
  });
});

/** With the keyboard, because a pointer that brings the focus is not the same. */
async function focusCard(page: Page): Promise<void> {
  const link = card(page, "Yarn Chase").getByRole("link");
  await filter(page).getByRole("link", { name: "Puzzles" }).focus();
  await page.keyboard.press("Tab");
  await expect(link).toBeFocused();
}

async function expectSmallWay(page: Page): Promise<void> {
  await cover(page).evaluate((element) =>
    Promise.all(element.getAnimations().map(({ finished }) => finished)),
  );
  const { way, fillsFrame } = await readCover(page);
  expect(Math.abs(way)).toBeLessThanOrEqual(12);
  expect(fillsFrame).toBe(true);
}

async function expectStillness(page: Page): Promise<void> {
  await expect(card(page, "Yarn Chase").getByRole("link")).toBeFocused();
  await card(page, "Yarn Chase").hover();
  expect(await cover(page).evaluate((element) => element.getAnimations().length)).toBe(0);
  expect((await readCover(page)).way).toBe(0);
}

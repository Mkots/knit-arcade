import { PLAYABLE } from "@knit-arcade/browser/registry";
import { expect, type Page, test } from "@playwright/test";

import { beReady, gameIn, standInForGameServer } from "./play-stand-ins.ts";

const isGameFocused = (page: Page): Promise<boolean> =>
  page.evaluate(() => document.activeElement?.tagName === "IFRAME");

const heading = (page: Page) => page.getByRole("heading", { name: "The game goes on elsewhere" });

// [test:game-integration/fr-021#1]
test("A game opens and the focus stays on the page", async ({ page }) => {
  const server = await standInForGameServer(page);
  await page.goto(`/play/${PLAYABLE}`);
  await expect(gameIn(page).getByRole("button", { name: "Be ready" })).toBeVisible();
  expect(await isGameFocused(page)).toBe(false);

  // Without a click, which would move the focus into the game.
  const back = page.getByRole("link", { name: "Back to the start page" });
  await back.focus();
  await gameIn(page).getByRole("button", { name: "Be ready" }).dispatchEvent("click");
  await server.waitFor("hello");
  await expect(gameIn(page).getByLabel("State", { exact: true })).toContainText('"commands"');
  await expect(back).toBeFocused();

  // The visitor enters the game, and its keys belong to it.
  await gameIn(page).getByRole("button", { name: "Send a command" }).focus();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  await server.waitFor("command");
  expect(await isGameFocused(page)).toBe(true);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("iframe")).toBeVisible();
});

// [test:game-integration/fr-021-closed#1]
test.describe("The frame disappears", () => {
  test("while the focus is inside of it", async ({ page }) => {
    const server = await standInForGameServer(page);
    await page.goto(`/play/${PLAYABLE}`);
    await beReady(page);
    expect(await isGameFocused(page)).toBe(true);
    await server.bye("replaced");
    await expect(heading(page)).toBeFocused();
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect(heading(page)).toBeFocused();
  });

  test("before it was ready, while the focus is inside of it", async ({ page }) => {
    await page.clock.install();
    await standInForGameServer(page);
    await page.goto(`/play/${PLAYABLE}`);
    await gameIn(page).getByRole("button", { name: "Load", exact: true }).click();
    await page.clock.runFor(61_000);
    await expect(page.getByRole("heading", { name: "The game did not get ready" })).toBeFocused();
  });

  test("while the focus is elsewhere, and it stays there", async ({ page }) => {
    const server = await standInForGameServer(page);
    await page.goto(`/play/${PLAYABLE}`);
    await beReady(page);
    const back = page.getByRole("link", { name: "Back to the start page" });
    await back.focus();
    await server.bye("replaced");
    await expect(heading(page)).toBeVisible();
    await expect(back).toBeFocused();
  });
});

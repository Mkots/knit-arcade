import { randomUUID } from "node:crypto";

import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { createGame, publish } from "@knit-arcade/browser/games";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { open, readOverflow, showEverything } from "@knit-arcade/browser/shell";
import type { Locator, Page } from "@playwright/test";

// Each project publishes games of its own.
const suffix = randomUUID().slice(0, 8);
const SOCKS = `socks-${suffix}`;
const SCARF = `scarf-${suffix}`;

/** Hidden games can save, and do not get in the way of the tests of the catalog. */
test.beforeAll(async () => {
  const socks = createGame(SOCKS, "Saving Socks", { capabilities: ["storage"] });
  const scarf = createGame(SCARF, "Saving Scarf", { capabilities: ["storage"] });
  await publish(socks(), scarf(), socks({ state: "hidden" }), scarf({ state: "hidden" }));
});

const part = (page: Page): Locator => page.getByRole("region", { name: "Saved games" });

/** Saves as the page of a game does. */
const save = (page: Page, gameId: string, document: object): Promise<number> =>
  page.evaluate(
    async ([address, body]) => {
      const response = await fetch(address, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body,
      });
      return response.status;
    },
    [
      `/api/v1/game-storage/${gameId}`,
      JSON.stringify({ document, formatVersion: 1, expectedRevision: 0 }),
    ] as const,
  );

/** A player with a saved game in both games, on the page of the account. */
async function openSavedGames(page: Page): Promise<void> {
  await registerPlayer(page);
  expect(await save(page, SOCKS, { pairs: 1 })).toBe(200);
  expect(await save(page, SCARF, { rows: "x".repeat(2500) })).toBe(200);
  await open(page, "/account");
  await expect(part(page).getByRole("article")).toHaveCount(2);
}

// [test:game-storage/fr-009-empty#1]
test("The list says that no game has saved anything", async ({ page }) => {
  await registerPlayer(page);
  await expect(part(page)).toContainText("No game has saved anything yet.");
  await expect(part(page).getByRole("button")).toHaveCount(0);
});

// [test:game-storage/fr-009-loading#1]
test("The list shows a placeholder until it is loaded", async ({ page }) => {
  const release = Promise.withResolvers<void>();
  await page.route("**/api/v1/game-storage?*", async (route) => {
    await release.promise;
    await route.continue();
  });
  await registerPlayer(page);
  await expect(part(page).locator("[aria-busy=true]")).toContainText("Loading…");
  release.resolve();
  await expect(part(page)).toContainText("No game has saved anything yet.");
  await expect(part(page)).not.toContainText("Loading…");
});

// [test:game-storage/fr-009-keyboard#1]
test("A saved game is deleted with the keyboard alone", async ({ page }) => {
  await openSavedGames(page);
  const remove = part(page).getByRole("button", { name: "Delete the saved game of Saving Socks" });
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(remove).toBeFocused({ timeout: 100 });
  }).toPass({ intervals: [0] });
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Delete the saved game of Saving Socks?" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(remove).toBeFocused();
  await expect(part(page).getByRole("article")).toHaveCount(2);

  await page.keyboard.press("Enter");
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("button", { name: "Delete for good" })).toBeFocused({
      timeout: 100,
    });
  }).toPass({ intervals: [0] });
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("The saved game of Saving Socks is deleted.")).toBeVisible();
  await expect(part(page).getByRole("article")).toHaveText([/Saving Scarf/]);
  // The button is gone, so the focus goes to the content of the page and not to its beginning.
  await expect(page.locator("main")).toBeFocused();
});

// [test:game-storage/fr-009-browser#1]
test("The list is used on a phone", async ({ page }) => {
  // The check for barriers needs the final colors, and not those of a dialog that appears.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openSavedGames(page);
  const entries = part(page).getByRole("article");
  await expect(entries.first()).toContainText("Saving Scarf");
  await expect(entries.first()).toContainText("2.5 kB");
  await expect(entries.last()).toContainText("0.1 kB");
  await expect(entries.last().locator("time")).toHaveAttribute("datetime", /^2\d{3}-.*Z$/);
  for (const size of [page.viewportSize(), { width: 320, height: 568 }]) {
    if (size !== null) await page.setViewportSize(size);
    expect(await readOverflow(page)).toBe(0);
  }
  await showEverything(page);
  expect(await findAccessibilityViolations(page)).toEqual([]);

  await entries.last().getByRole("button").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("It is gone for good");
  expect(await findAccessibilityViolations(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Delete for good" }).click();
  await expect(entries).toHaveText([/Saving Scarf/]);
  await page.reload();
  await expect(entries).toHaveText([/Saving Scarf/]);
});

test("A deletion that fails says so, and the saved game stays", async ({ page }) => {
  await openSavedGames(page);
  await page.route("**/api/v1/game-storage/*", (route) => route.abort());
  await part(page).getByRole("button", { name: "Delete the saved game of Saving Socks" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Delete for good" }).click();
  await expect(dialog.getByRole("alert")).toContainText("cannot reach this part");
  await dialog.getByRole("button", { name: "Keep it" }).click();
  await expect(part(page).getByRole("article")).toHaveCount(2);
});

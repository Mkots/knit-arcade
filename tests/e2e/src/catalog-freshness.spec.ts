import { randomUUID } from "node:crypto";

import { createGame, publish } from "@knit-arcade/browser/games";
import { expect, type Page, test } from "@playwright/test";

/** The copy of the web application lives for 30 seconds. The rest is for the request. */
const COPY_MS = 35_000;
const SHARED_SECONDS = 60;

/** Loads the page as a new visitor until it says this. A browser may keep what it got before for one more minute. */
async function waitForPage(page: Page, path: string, text: string): Promise<void> {
  await expect(async () => {
    const response = await page.request.get(path);
    expect(response.headers()["cache-control"]).toBe(`public, max-age=${SHARED_SECONDS}`);
    expect(await response.text()).toContain(text);
  }).toPass({ timeout: COPY_MS });
}

// [test:game-catalog/sc-001#1]
test("A published change is visible within 90 seconds", { tag: "@desktop" }, async ({ page }) => {
  test.setTimeout(4 * COPY_MS);
  const gameId = `fresh-${randomUUID().slice(0, 8)}`;
  const change = createGame(gameId, "Fresh Wool");
  await page.request.get("/games");

  await publish(change());
  await waitForPage(page, "/games", `/games/${gameId}`);
  await waitForPage(page, `/games/${gameId}`, "Fresh Wool");

  // Both pages are copies from before the change now.
  await publish(change({ title: { en: "Washed Wool" } }), change({ state: "hidden" }));
  await waitForPage(page, `/games/${gameId}`, "This game is not available at the moment.");
  await expect(async () => {
    expect(await (await page.request.get("/games")).text()).not.toContain(`/games/${gameId}`);
  }).toPass({ timeout: COPY_MS });
});

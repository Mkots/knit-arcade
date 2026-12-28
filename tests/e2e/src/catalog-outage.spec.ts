import { API, GATEWAY_KEY, OWN_WEB } from "@knit-arcade/browser/addresses";
import { expect, test } from "@playwright/test";

import { answerSite } from "./content.ts";
import { startOwnWeb } from "./own-web.ts";

const readAnswer = async (path: string): Promise<unknown> =>
  (await fetch(new URL(path, API), { headers: { "x-gateway-key": GATEWAY_KEY } })).json();

/** The time in which nobody asks for the copy, and some more for the page. */
const FRESH_MS = 40_000;

// [test:game-catalog/fr-018#1]
test(
  "The backend stops, and the catalog stays usable as a copy",
  { tag: "@desktop" },
  async ({ page }) => {
    test.setTimeout(90_000);
    const answers = {
      "/v1/games": await readAnswer("/v1/games"),
      "/v1/games/yarn-chase": await readAnswer("/v1/games/yarn-chase"),
      "/v1/site": answerSite(),
    };
    await using web = await startOwnWeb(answers);
    const main = page.locator("main");
    // Not with the page, whose browser would keep what it got for a minute.
    for (const path of ["/games", "/games/yarn-chase"]) await fetch(`${OWN_WEB}${path}`);
    web.answer(undefined);

    await expect(async () => {
      const response = await fetch(`${OWN_WEB}/games`);
      expect(response.status).toBe(200);
      // So the return of the backend is visible at once.
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    }).toPass({ timeout: FRESH_MS });
    await page.goto(`${OWN_WEB}/games`);
    await expect(main).toContainText("playing with beads has to wait");
    await main.getByRole("link", { name: "Yarn Chase" }).click();
    const panel = page.getByRole("region", { name: "Play", exact: true });
    await expect(panel).toContainText("Playing with beads is not possible at the moment.");
    await panel.getByRole("link", { name: /demo/ }).click();
    await expect(page).toHaveURL(`${OWN_WEB}/play/yarn-chase`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Yarn Chase");
    await expect(page.locator('iframe[title="Yarn Chase"]')).toBeVisible();
  },
);

test("Without a copy, the pages are only unavailable for now", async ({ page }) => {
  await using web = await startOwnWeb(undefined);
  for (const path of ["/games", "/games/yarn-chase", "/games/never-heard-of-it"]) {
    const response = await page.goto(`${OWN_WEB}${path}`);
    expect(response?.status()).toBe(503);
    expect(response?.headers()["retry-after"]).toBe("30");
    expect(response?.headers()["cache-control"]).toBe("private, no-store");
    await expect(page.locator("main")).toContainText("right now");
    await expect(page.locator("main")).not.toContainText("There is nothing at this address.");
  }
  await page.goto(`${OWN_WEB}/games`);
  web.answer({ "/v1/games": { games: [], categories: [] } });
  await expect(async () => {
    await page.getByRole("link", { name: "Try again" }).click({ timeout: 500 });
    await expect(page.getByText("There are no games yet.")).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 10_000 });
});

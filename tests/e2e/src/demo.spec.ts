import { API, WEB } from "@knit-arcade/browser/addresses";
import { PLAYABLE } from "@knit-arcade/browser/registry";
import { expect, type Page, test } from "@playwright/test";

import { beReady, gameIn, standInForGameServer } from "./play-stand-ins.ts";

const status = (page: Page) => page.getByRole("main").locator("output");
const press = (page: Page, name: string) => gameIn(page).getByRole("button", { name }).click();
const answer = (page: Page, name: string) => gameIn(page).getByLabel(`Answer to ${name}`);

/** Every request of the page to the platform, except for its own files and the state on the start page. */
function recordRequests(page: Page): string[] {
  const requests: string[] = [];
  page.on("request", (request) => {
    const { origin, pathname } = new URL(request.url());
    const isPlatform = origin === API || (origin === WEB && pathname.startsWith("/api/"));
    if (isPlatform) requests.push(`${request.method()} ${pathname}`);
  });
  return requests;
}

// [test:game-integration/fr-018#1]
test("A guest plays a demo, saves, and starts another one", async ({ page }) => {
  const requests = recordRequests(page);
  const server = await standInForGameServer(page);
  await page.goto(`/play/${PLAYABLE}`);
  await beReady(page);
  await expect(status(page)).toHaveText("You are playing a demo. Nothing of it is kept.");
  await expect(gameIn(page).getByLabel("Session", { exact: true })).toContainText('"mode":"demo"');

  await press(page, "Save");
  await expect(answer(page, "Save")).toContainText('"revision":1');
  await press(page, "Send a command");
  await expect(gameIn(page).getByLabel("State", { exact: true })).toContainText('"commands":1');
  await press(page, "Buy an extra attempt");
  await expect(answer(page, "Buy an extra attempt")).toContainText("sign_in_required");

  // The game starts another one by itself.
  await press(page, "Leave the session");
  await expect(page.getByRole("heading", { name: "Your result" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Score120");
  await beReady(page);
  await expect(page.getByRole("heading", { name: "Your result" })).toHaveCount(0);

  // The visitor asks for it outside of the frame, and the document is still there.
  await press(page, "Leave the session");
  await expect(page.getByRole("link", { name: "Sign in to play for beads" })).toHaveAttribute(
    "href",
    `/sign-in?to=%2Fplay%2F${PLAYABLE}`,
  );
  await page.getByRole("button", { name: "Play another demo" }).click();
  await server.waitFor("hello", 3);
  await press(page, "Load");
  await expect(answer(page, "Load")).toContainText('"document":{"runs":1}');

  // With the frame, the document is gone.
  await page.getByRole("button", { name: "Leave the game" }).click();
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.getByRole("button", { name: "Play another demo" }).click();
  await beReady(page);
  await press(page, "Load");
  await expect(answer(page, "Load")).toContainText('"document":null');

  expect(server.received.filter(({ type }) => type === "hello")).toEqual(
    Array.from({ length: 4 }, () => ({
      type: "hello",
      gameId: PLAYABLE,
      clientVersion: "1.0.0",
      mode: "demo",
    })),
  );
  expect(requests).toEqual([]);
});

// [test:game-integration/fr-018-empty#1]
test("The lists of quests and achievements are empty in demo mode", async ({ page }) => {
  const requests = recordRequests(page);
  await standInForGameServer(page);
  await page.goto(`/play/${PLAYABLE}`);
  await beReady(page);
  await press(page, "List the progress");
  await expect(answer(page, "List the progress")).toHaveText('{"quests":[],"achievements":[]}');
  expect(requests).toEqual([]);
});

import { DEMO_PAGE, startDemoCommand } from "@knit-arcade/browser/demo-command";
import { expect, type Page, test } from "@playwright/test";

import { cardOf } from "./host-stand-in.ts";
import { createKeyboardPlayer, findAllPairs } from "./player.ts";

let stop: () => Promise<void>;

test.beforeEach(async () => {
  stop = await startDemoCommand("memory-grid");
});

test.afterEach(() => stop());

async function openAlone(page: Page) {
  await page.goto(DEMO_PAGE);
  const game = page.frameLocator("iframe");
  await expect(cardOf(game, 1)).toHaveAccessibleName("Row 1, column 1: face down");
  return game;
}

// [test:memory-grid/fr-019#1]
test("The game is played alone while the platform is off", async ({ page }) => {
  const hosts = new Set<string>();
  page.on("request", (request) => hosts.add(new URL(request.url()).host));
  page.on("websocket", (socket) => hosts.add(new URL(socket.url()).host));
  const game = await openAlone(page);
  await findAllPairs(game, (card) => cardOf(game, card).click());
  await expect(game.getByRole("heading", { name: "All pairs found" })).toBeVisible();
  await expect(page.locator("#state")).toContainText("Ended: completed, score");

  await game.getByRole("button", { name: "Play another demo" }).click();
  await expect(game.getByRole("definition").first()).toHaveText("0 of 8");
  await expect(cardOf(game, 1)).toHaveAccessibleName("Row 1, column 1: face down");
  // The page, the client and the Game Server of this command.
  expect([...hosts].toSorted()).toEqual(["127.0.0.1:4102", "127.0.0.1:4110", "127.0.0.1:4111"]);
});

// [test:memory-grid/sc-001#1]
test.describe("A whole attempt is completed with the keyboard, also at 320 pixels", () => {
  for (const [name, size] of [
    ["on the desktop", { width: 1280, height: 720 }],
    ["at 320 pixels", { width: 320, height: 640 }],
  ] as const) {
    test(name, async ({ page }) => {
      await page.setViewportSize(size);
      const game = await openAlone(page);
      // From the page into the frame, without a mouse.
      for (let stops = 0; stops < 5; stops += 1) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- one key after the other
        await page.keyboard.press("Tab");
        // oxlint-disable-next-line eslint/no-await-in-loop -- one key after the other
        if (await cardOf(game, 1).evaluate((card) => card.matches(":focus"))) break;
      }
      await expect(cardOf(game, 1)).toBeFocused();
      await findAllPairs(game, createKeyboardPlayer(page));

      const result = game.locator("section");
      await expect(result.getByRole("heading", { name: "All pairs found" })).toBeFocused();
      await expect(result).toContainText(/Score \d+/);
      await page.keyboard.press("Tab");
      await expect(result.getByRole("button", { name: "Play another demo" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(cardOf(game, 16)).toHaveAccessibleName("Row 4, column 4: face down");
      expect(await game.locator(":focus").count()).toBe(1);
    });
  }
});

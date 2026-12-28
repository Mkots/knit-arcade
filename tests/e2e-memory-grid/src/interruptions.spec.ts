import { MEMORY_GRID } from "@knit-arcade/browser/addresses";
import { expect, test } from "@playwright/test";

import { cardOf, expectBoard, openInStandIn } from "./host-stand-in.ts";
import { FIRST_CARD, MISMATCH } from "./views.ts";

// [test:memory-grid/fr-020#1]
test("The connection of a paid attempt returns after 20 seconds", async ({ page }) => {
  await page.clock.install();
  const host = await openInStandIn(page, {
    mode: "paid",
    onReady: ({ start }) => start(FIRST_CARD),
  });
  const { game } = host;
  await expectBoard(game);
  await host.emit("play.paused", { reason: "connection", remainingMs: 60_000 });
  await expect(game.getByText("The connection is interrupted", { exact: true })).toBeVisible();
  await page.clock.fastForward(20_000);

  // The last board stays, and takes no selection.
  await expect(cardOf(game, 1)).toHaveAccessibleName("Row 1, column 1: Sheep, open");
  await expect(cardOf(game, 11)).toBeDisabled();
  await cardOf(game, 16).focus();
  await page.keyboard.press("Enter");
  expect(host.commands()).toEqual([]);

  // A selection from before the loss was handled in the meantime.
  await host.emit("play.resumed", {});
  await host.show(MISMATCH);
  await expect(game.getByText("The connection is interrupted", { exact: true })).toBeHidden();
  await expect(cardOf(game, 6)).toHaveAccessibleName("Row 2, column 2: Hat, open");
  await cardOf(game, 11).click();
  await expect.poll(host.commands).toEqual([{ kind: "open", card: 11 }]);
});

// [test:memory-grid/fr-020-demo#1]
test("The connection of a demo attempt is lost", async ({ page }) => {
  const host = await openInStandIn(page);
  const { game } = host;
  await host.show(FIRST_CARD);
  await host.end("failed", null);
  await expect(game.getByRole("heading", { name: "The attempt is over" })).toBeVisible();
  await expect(cardOf(game, 11)).toBeDisabled();

  await game.getByRole("button", { name: "Play another demo" }).click();
  await expect(game.getByRole("heading", { name: "The attempt is over" })).toBeHidden();
  await expect(cardOf(game, 1)).toHaveAccessibleName("Row 1, column 1: face down");
  expect(host.requests.filter(({ method }) => method === "play.ready")).toHaveLength(2);
});

// [test:memory-grid/fr-020-alone#1]
test("The game is opened without a page of the platform", async ({ page }) => {
  await page.goto(MEMORY_GRID);
  const message = page.getByRole("main").getByText("Memory Grid is played inside of Knit Arcade.");
  await expect(message.first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Knit Arcade" })).toBeVisible();
  await expect(page.getByRole("grid")).toBeHidden();
  await expect(page.getByRole("gridcell")).toHaveCount(0);
});

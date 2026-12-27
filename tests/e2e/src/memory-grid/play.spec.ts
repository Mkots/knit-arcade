import { expect, test } from "@playwright/test";

import { cardOf, openInStandIn } from "./host-stand-in.ts";
import { COMPLETED, FIRST_CARD, MISMATCH, PAIR } from "./views.ts";

// [test:memory-grid/fr-010#1]
test("A changed client cannot change the board, and the game only sends selections", async ({
  page,
}) => {
  const host = await openInStandIn(page);
  const { game } = host;
  await cardOf(game, 1).click();
  await expect.poll(host.selections).toEqual([{ kind: "open", card: 1 }]);
  // Without an answer of the server, the card stays closed.
  await expect(cardOf(game, 1)).toHaveAccessibleName("Row 1, column 1: face down");

  // The server says something else than the client asked for, and only that is shown.
  await host.show(MISMATCH);
  await expect(cardOf(game, 1)).toHaveAccessibleName("Row 1, column 1: Sheep, open");
  await expect(cardOf(game, 6)).toHaveAccessibleName("Row 2, column 2: Hat, open");
  await expect(game.getByRole("definition")).toHaveText(["0 of 8", "9", "2:56", "0"]);
  // An open card sends nothing.
  await cardOf(game, 1).click({ force: true });
  await cardOf(game, 9).click();
  await host.show(PAIR);
  await expect(cardOf(game, 6)).toHaveAccessibleName("Row 2, column 2: face down");
  await expect(cardOf(game, 9)).toHaveAccessibleName("Row 3, column 1: face down");
  await expect(cardOf(game, 1)).toHaveAccessibleName("Row 1, column 1: Ball of yarn, found");
  await expect(game.getByRole("definition")).toHaveText(["1 of 8", "9", "2:52", "50"]);

  // All pairs are visible, but the end is a decision of the server.
  await host.show(COMPLETED);
  await expect(game.getByRole("definition").first()).toHaveText("8 of 8");
  await expect(game.getByRole("heading", { name: "All pairs found" })).toBeHidden();
  await host.end("completed", 820);
  await expect(game.getByRole("heading", { name: "All pairs found" })).toBeVisible();

  expect(host.requests).toEqual([
    { method: "progress.list", payload: {} },
    { method: "play.ready", payload: { clientVersion: "1.0.0" } },
    { method: "play.command", payload: { seq: 1, command: { kind: "open", card: 1 } } },
    { method: "play.command", payload: { seq: 2, command: { kind: "open", card: 9 } } },
  ]);
});

// [test:memory-grid/fr-010-loading#1]
test("The game says that it is loading until the first state arrives", async ({ page }) => {
  const host = await openInStandIn(page, {
    onReady: ({ emit }) =>
      emit("play.started", { mode: "demo", resumed: false, remainingMs: 870_000 }),
  });
  await expect(host.game.getByText("The cards are being dealt…", { exact: true })).toBeVisible();
  await expect(host.game.getByRole("gridcell")).toHaveCount(0);
  await host.show(FIRST_CARD);
  await expect(host.game.getByRole("gridcell")).toHaveCount(16);
  await expect(host.game.getByText("The cards are being dealt…", { exact: true })).toBeHidden();
});

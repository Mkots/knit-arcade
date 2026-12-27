import { expect, test } from "@playwright/test";

import { MIDDLE, openInStandIn } from "./host-stand-in.ts";

// [test:meteor-rush/fr-020#1]
test("The player leaves after a question, and the run ends with its score", async ({ page }) => {
  const { game, show, count, end, commands } = await openInStandIn(page, { mode: "paid" });
  await show(MIDDLE);
  const leave = game.getByRole("button", { name: "Leave", exact: true });
  const question = game.getByRole("heading", { name: "Leave this run?" });
  await leave.click();
  await expect(question).toBeVisible();
  await expect(game.locator(".panel")).toContainText("It then ends with 310 points.");

  // The run goes on behind the question, and can be steered.
  await show({ ...MIDDLE, step: 440, score: 320 });
  await expect(game.locator(".panel")).toContainText("It then ends with 320 points.");
  await expect(game.getByRole("definition").nth(1)).toHaveText("98 s");
  await page.keyboard.down("ArrowRight");
  await expect.poll(commands).toEqual([{ kind: "target", x: 360 }]);
  await page.keyboard.up("ArrowRight");

  await game.getByRole("button", { name: "Play on" }).click();
  await expect(question).toBeHidden();
  await leave.click();
  await page.keyboard.press("Escape");
  await expect(question).toBeHidden();
  expect(count("play.exit")).toBe(0);

  await leave.click();
  await game.getByRole("button", { name: "Leave the run" }).click();
  await expect.poll(() => count("play.exit")).toBe(1);
  await end("abandoned", 320, 133);
  await expect(game.getByRole("heading", { name: "You left the run" })).toBeVisible();
  await expect(game.locator(".panel")).toContainText("320 of 2400 points");
  await expect(question).toBeHidden();
});

// [test:meteor-rush/fr-020-ended#1]
test("The run ends while the game asks whether to leave", async ({ page }) => {
  const { game, show, count, end } = await openInStandIn(page);
  await show(MIDDLE);
  await game.getByRole("button", { name: "Leave", exact: true }).click();
  await expect(game.getByRole("button", { name: "Leave the run" })).toBeVisible();
  await end("completed", 1500, 625);
  await expect(game.getByRole("heading", { name: "You made it through!" })).toBeVisible();
  await expect(game.locator(".panel")).toContainText("1500 of 2400 points");
  await expect(game.getByRole("button", { name: "Leave the run" })).toHaveCount(0);
  await expect(game.getByRole("heading", { name: "Leave this run?" })).toHaveCount(0);
  expect(count("play.exit")).toBe(0);
});

import { startDemoServer } from "@knit-arcade/browser/demo-command";
import { expect, test } from "@playwright/test";

import { fieldOf } from "./host-stand-in.ts";
import { watchRun } from "./run-in-progress.ts";

let stop: () => Promise<void>;

test.beforeEach(async () => {
  stop = await startDemoServer("meteor-rush");
});

test.afterEach(() => stop());

test(
  "A guest plays the demo in the platform with the real Game Server",
  { tag: "@desktop" },
  async ({ page }) => {
    test.setTimeout(180_000);
    const run = watchRun(page);
    await page.goto("/play/meteor-rush");
    const game = page.frameLocator('iframe[title="Meteor Rush"]');
    await expect(page.getByRole("main").locator("output")).toHaveText(
      "You are playing a demo. Nothing of it is kept.",
    );
    await fieldOf(game).focus();
    await page.keyboard.down("ArrowRight");
    await expect.poll(run.shipX).toBe(344);
    await page.keyboard.up("ArrowRight");
    await expect(
      game.getByText("This was a demo. The result does not count.", { exact: true }),
    ).toBeVisible({
      timeout: 125_000,
    });
    await expect(page.getByText("This was a demo, so nothing of it is kept.")).toBeVisible();

    await game.getByRole("button", { name: "Play another demo" }).click();
    await expect(game.getByRole("definition").first()).toHaveText("3");
    await expect.poll(run.shipX).toBe(180);
  },
);

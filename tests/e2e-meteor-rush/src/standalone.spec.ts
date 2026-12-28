import { METEOR_RUSH } from "@knit-arcade/browser/addresses";
import { DEMO_PAGE, startDemoCommand } from "@knit-arcade/browser/demo-command";
import { expect, type Page, test } from "@playwright/test";

import { fieldOf, LOST, openInStandIn, START } from "./host-stand-in.ts";
import { watchRun } from "./run-in-progress.ts";

/** Without steering, a run is lost long before this. */
const RUN_MS = 125_000;

/** Waits for the end of a run in which nobody steers any more. */
async function expectResult(page: Page): Promise<void> {
  const panel = page.frameLocator("iframe").locator(".panel");
  await expect(panel.getByRole("button", { name: "Play another demo" })).toBeVisible({
    timeout: RUN_MS,
  });
  await expect(panel).toContainText(/\d+ of 2400 points/);
  await expect(panel).toContainText("This was a demo. The result does not count.");
}

// [test:meteor-rush/fr-019#1]
test(
  "The game is played alone while the platform is off",
  { tag: "@desktop" },
  async ({ page }) => {
    test.setTimeout(RUN_MS + 60_000);
    const stop = await startDemoCommand("meteor-rush");
    try {
      const run = watchRun(page);
      await page.goto(DEMO_PAGE);
      const game = page.frameLocator("iframe");
      await expect(game.getByRole("definition").first()).toHaveText("3");
      await expect.poll(run.shipX).toBe(180);
      await fieldOf(game).focus();
      await page.keyboard.down("ArrowLeft");
      await expect.poll(run.shipX).toBe(16);
      await page.keyboard.up("ArrowLeft");
      await expectResult(page);
      await expect(page.locator("#state")).toContainText(/Ended: (completed|defeated), score \d+/);
      const last = run.views().at(-1);
      expect(last?.lives === 0 || last?.step === 2400).toBe(true);

      // Another run with other meteors begins from the start.
      const seen = run.views().length;
      await game.getByRole("button", { name: "Play another demo" }).click();
      await expect.poll(() => run.views()[seen]?.score).toBe(0);
      expect(run.views()[seen]?.step).toBeLessThan(20);
      await expect(game.locator(".panel")).toBeHidden();
      // The page, the client and the Game Server of this command.
      expect(run.hosts()).toEqual(["127.0.0.1:4101", "127.0.0.1:4110", "127.0.0.1:4111"]);
    } finally {
      await stop();
    }
  },
);

// [test:meteor-rush/fr-019-demo#1]
test("A lost demo shows its result without an offer and starts again", async ({ page }) => {
  const { game, show, end, count } = await openInStandIn(page, { mode: "demo" });
  await show(LOST);
  await end("defeated", 600, 250);
  const panel = game.locator(".panel");
  await expect(panel).toContainText("600 of 2400 points");
  await expect(panel).toContainText("This was a demo. The result does not count.");
  await expect(panel.getByRole("button")).toHaveText(["Play another demo"]);
  await expect(panel).not.toContainText(/attempt|continue|beads/i);

  await panel.getByRole("button").click();
  await expect.poll(() => count("play.ready")).toBe(2);
  await show(START);
  await expect(panel).toBeHidden();
  await expect(game.getByRole("definition")).toHaveText(["3", "120 s", "0"]);
  expect(count("purchase.request")).toBe(0);
});

// [test:meteor-rush/fr-019-alone#1]
test("The game is opened without a page around it", async ({ page }) => {
  await page.goto(METEOR_RUSH);
  const message = page.getByRole("main").locator(".panel");
  await expect(message.getByRole("heading")).toHaveText("Open this game in the arcade");
  await expect(message).toContainText("Meteor Rush only runs on a page of the arcade.");
  await expect(page.getByRole("definition")).toHaveCount(0);
  await expect(page.getByRole("button")).toHaveCount(0);
  await expect(page.getByText("How to play")).toBeHidden();
});

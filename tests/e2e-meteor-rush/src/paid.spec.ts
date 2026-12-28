import { METEOR_RUSH } from "@knit-arcade/browser/addresses";
import {
  confirm,
  expectBalance,
  payStake,
  readPayout,
  sellGame,
} from "@knit-arcade/browser/paid-games/session";
import { test } from "@knit-arcade/browser/player";
import { expect } from "@playwright/test";

import { watchRun } from "./run-in-progress.ts";

const TITLE = "Paid Meteor Rush";
/** A ship that stays in its place is hit sooner or later. */
const DEFEAT_MS = 100_000;

const gameId = sellGame("meteor-rush", TITLE, {
  entryUrl: `${METEOR_RUSH}/`,
  capabilities: ["play", "purchases", "preferences"],
  maxScore: 2400,
});

test(
  "A paid run goes on after a continue, is settled, and another attempt starts in the same frame",
  { tag: "@desktop" },
  async ({ page }) => {
    test.setTimeout(2 * DEFEAT_MS + 60_000);
    const run = watchRun(page);
    const game = await payStake(page, gameId(), TITLE);
    const panel = game.locator(".panel");
    const goOn = panel.getByRole("button", { name: "Continue with 1 life" });
    await expect(goOn).toBeVisible({ timeout: DEFEAT_MS });
    const defeat = run.views().at(-1);
    if (defeat === undefined) throw new Error("There was no run");
    expect(defeat.lives).toBe(0);
    await expect(panel).toContainText(`Your score is ${defeat.score}.`);

    await goOn.click();
    await confirm(page, "try");
    await expect(panel).toBeHidden();
    const next = run.views().find(({ step, lives }) => step >= defeat.step && lives === 1);
    expect(next).toMatchObject({ isProtected: true, ship: defeat.ship });
    expect(next?.score).toBeGreaterThanOrEqual(defeat.score);

    // The second defeat is accepted.
    await panel.getByRole("button", { name: "End the run" }).click({ timeout: DEFEAT_MS });
    await expect(panel).toContainText(/\d+ of 2400 points/);
    const score = run.views().at(-1)?.score;
    await expect(panel).toContainText(`${score} of 2400 points`);
    const payout = await readPayout(page);

    await panel.getByRole("button", { name: "Ask for another attempt" }).click();
    await confirm(page, "attempt");
    await expect(panel).toBeHidden();
    await expect(game.getByRole("definition").first()).toHaveText("3");
    await expect(page.locator("iframe")).toHaveCount(1);
    await expectBalance(page, payout);
  },
);

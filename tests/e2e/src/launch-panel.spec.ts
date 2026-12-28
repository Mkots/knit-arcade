import {
  createEmail,
  expect,
  loseSession,
  PASSWORD,
  registerPlayer,
  sendCredentials,
  test,
} from "@knit-arcade/browser/player";
import { open } from "@knit-arcade/browser/shell";
import type { Locator, Page } from "@playwright/test";
import { z } from "zod";

import { answerPlayer } from "./game-stand-ins.ts";

const GAME = "/games/yarn-chase";
const panel = (page: Page): Locator => page.getByRole("region", { name: "Play", exact: true });
const demo = (page: Page): Locator => panel(page).getByRole("link", { name: /demo/ });
const start = (page: Page): Locator =>
  panel(page).getByRole("button", { name: "Play with this stake" });

/** The choice that the play page finds in the history. */
const readChoice = (page: Page): Promise<unknown> => page.evaluate("history.state.launch");

// [test:game-catalog/fr-013#1]
test.describe("A guest is told what a demo lacks, signs in and is back at the game", () => {
  test("after a registration, and after a sign-in", async ({ page }) => {
    await open(page, GAME);
    await expect(demo(page)).toBeVisible();
    await expect(panel(page)).toContainText(
      "A demo has no rewards, no saved progress and no place in the rankings.",
    );
    await expect(panel(page).getByRole("radio")).toHaveCount(0);

    const email = createEmail();
    await panel(page).getByRole("link", { name: "Create an account" }).click();
    await sendCredentials(page, { email });
    await expect(page).toHaveURL(GAME);
    await expect(page.getByText(/^Hello, /)).toBeVisible();
    await expect(panel(page).getByRole("link", { name: "Sign in" })).toHaveCount(0);

    await loseSession(page);
    await open(page, GAME);
    await panel(page).getByRole("link", { name: "Sign in" }).click();
    await sendCredentials(page, { email, password: PASSWORD });
    await expect(page).toHaveURL(GAME);
    await expect(page.getByText(/^Hello, /)).toBeVisible();
  });

  test("and starts the demo without any account", async ({ page }) => {
    await open(page, GAME);
    await demo(page).click();
    await expect(page).toHaveURL("/play/yarn-chase");
    expect(await readChoice(page)).toEqual({ mode: "demo" });
  });
});

test.describe("A player", () => {
  test.beforeEach(({ page }) => registerPlayer(page));

  // [test:game-catalog/fr-014#1]
  test.describe("hands over one choice, and only what the balance covers", () => {
    test("presses the start with a stake twice, and the play page gets one choice", async ({
      page,
    }) => {
      await answerPlayer(page, { beads: 60 });
      await open(page, GAME);
      // Without a stake, nothing starts.
      await start(page).click();
      await expect(page).toHaveURL(GAME);

      await panel(page).getByRole("radio", { name: "50 beads" }).check();
      const before = await page.evaluate(() => history.length);
      await start(page).evaluate((button) => {
        if (!(button instanceof HTMLButtonElement)) throw new Error("This is no button");
        button.click();
        button.click();
      });
      await expect(page).toHaveURL("/play/yarn-chase");
      expect(await page.evaluate(() => history.length)).toBe(before + 1);
      const choice = z
        .strictObject({ mode: z.literal("paid"), stake: z.literal(50), operationKey: z.uuid() })
        .parse(await readChoice(page));

      // A new confirmation is a new choice.
      await page.goBack();
      await panel(page).getByRole("radio", { name: "10 beads" }).check();
      await start(page).click();
      await expect(page).toHaveURL("/play/yarn-chase");
      const second = z.looseObject({ stake: z.literal(10), operationKey: z.uuid() });
      expect(second.parse(await readChoice(page)).operationKey).not.toBe(choice.operationKey);
    });

    test("whose balance cannot be read is offered no stake", async ({ page }) => {
      await answerPlayer(page, {});
      await open(page, GAME);
      await expect(panel(page).getByRole("alert")).toContainText("cannot read your beads");
      await expect(panel(page).getByRole("radio")).toHaveCount(0);
      await expect(demo(page)).toBeVisible();
      await answerPlayer(page, { beads: 100 });
      await panel(page).getByRole("button", { name: "Try again" }).click();
      await expect(panel(page).getByRole("radio", { name: "100 beads" })).toBeEnabled();
    });
  });

  // [test:game-catalog/fr-014-stakes#1]
  test("with 60 beads can choose three of the four stakes", async ({ page }) => {
    await answerPlayer(page, { beads: 60 });
    await open(page, GAME);
    await expect(panel(page)).toContainText("You have 60 beads.");
    for (const stake of [10, 20, 50]) {
      await expect(panel(page).getByRole("radio", { name: `${stake} beads` })).toBeEnabled();
    }
    const tooExpensive = panel(page).getByRole("radio", { name: "100 beads" });
    await expect(tooExpensive).toBeDisabled();
    await expect(tooExpensive).toHaveAccessibleDescription("more than you have");
    await expect(demo(page)).toBeVisible();
  });

  // [test:game-catalog/fr-014-refill#1]
  test("with 9 beads is led to the daily refill", async ({ page }) => {
    await answerPlayer(page, { beads: 9 });
    await open(page, GAME);
    await expect(panel(page).getByRole("link", { name: "Go to the daily refill" })).toBeVisible();
    await expect(panel(page).getByRole("radio")).toHaveCount(0);
    await expect(demo(page)).toBeVisible();
    await panel(page).getByRole("link", { name: "Go to the daily refill" }).click();
    await expect(page).toHaveURL("/wallet");
  });

  // [test:game-catalog/fr-014-open#1]
  test("with an open session in another game is led there", async ({ page }) => {
    const openGame = { id: "button-pairs", title: "Button Pairs" };
    await answerPlayer(page, { beads: 500, openGame });
    await open(page, GAME);
    await expect(panel(page)).toContainText("You have an open session in Button Pairs.");
    await expect(panel(page).getByRole("radio")).toHaveCount(0);
    await expect(demo(page)).toBeVisible();
    await panel(page).getByRole("link", { name: "Return to the session" }).click();
    await expect(page).toHaveURL("/play/button-pairs");
    // The play page looks for the session itself.
    expect(await readChoice(page)).toBeUndefined();
  });

  // [test:game-catalog/fr-014-history#1]
  test("goes from the launch panel to the past sessions, also when no stake can be chosen", async ({
    page,
  }) => {
    const history = panel(page).getByRole("link", { name: "Your past games" });
    await answerPlayer(page, {});
    await open(page, GAME);
    await expect(panel(page).getByRole("alert")).toBeVisible();
    await expect(history).toBeVisible();
    await answerPlayer(page, { beads: 60 });
    await open(page, GAME);
    await expect(panel(page)).toContainText("You have 60 beads.");
    await history.click();
    await expect(page).toHaveURL("/sessions");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your past games");
  });
});

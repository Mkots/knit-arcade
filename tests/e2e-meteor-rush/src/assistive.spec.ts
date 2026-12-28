import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { expect, test } from "@playwright/test";

import {
  announcement,
  fieldOf,
  LOST,
  MIDDLE,
  openInStandIn,
  DARK,
  type StandIn,
} from "./host-stand-in.ts";

const OFFER = { remainingMs: 30_000, continuesLeft: 1 };

const SCREENS: readonly (readonly [string, string, (host: StandIn) => Promise<void>])[] = [
  ["the start", "How to play", async () => undefined],
  [
    "the question before leaving",
    "Leave this run?",
    (host) => host.game.getByRole("button", { name: "Leave", exact: true }).click(),
  ],
  [
    "a pause",
    "Paused",
    (host) => host.emit("play.paused", { reason: "connection", remainingMs: 60_000 }),
  ],
  [
    "an offer",
    "No lives left",
    async (host) => {
      await host.show(LOST);
      await host.emit("play.continue_offered", OFFER);
    },
  ],
  ["the result", "The meteors got you", (host) => host.end("defeated", 600, 250)],
];

// [test:meteor-rush/fr-017#1]
test.describe(
  "All controls and messages work with a keyboard and a screen reader",
  { tag: "@desktop" },
  () => {
    test("in a whole paid run without a pointer", async ({ page }) => {
      const { game, show, emit, end, count } = await openInStandIn(page, {
        mode: "paid",
        isFocused: false,
        answers: { "purchase.request": () => ({ status: "completed" }) },
      });
      const said = announcement(game);
      const focused = game.locator(":focus");
      await expect(said).toHaveRole("status");
      await expect(said).toHaveText("The run has started. You have 3 lives.");
      // The explanation belongs to the field, and says what is needed.
      await expect(fieldOf(game)).toHaveRole("application");
      await expect(fieldOf(game)).toHaveAccessibleDescription(
        /hold ← → or A D.*You need to see the field to play this game/,
      );

      await show({ step: 100, lives: 2, hits: 1 });
      await expect(said).toHaveText("Hit. 2 lives left.");
      await show({ step: 200, lives: 1, hits: 2 });
      await expect(said).toHaveText("Hit. 1 life left.");

      await emit("play.paused", { reason: "connection", remainingMs: 60_000 });
      await expect(said).toContainText("Paused. The connection was lost.");
      await emit("play.resumed", {});
      await expect(said).toHaveText("The run goes on.");

      // From the page into the frame.
      const leave = game.getByRole("button", { name: "Leave", exact: true });
      for (let stops = 0; stops < 4; stops += 1) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- one key after the other
        await page.keyboard.press("Tab");
        // oxlint-disable-next-line eslint/no-await-in-loop -- one key after the other
        if (await leave.evaluate((button) => button.matches(":focus"))) break;
      }
      await expect(leave).toBeFocused();
      await expect(leave).toHaveCSS("outline-style", "solid");
      await page.keyboard.press("Enter");
      await expect(focused).toHaveText("Play on");
      await expect(focused).toHaveCSS("outline-style", "solid");
      await page.keyboard.press("Enter");
      // The focus is not lost with the question.
      await expect(fieldOf(game)).toBeFocused();

      await show(LOST);
      await emit("play.continue_offered", OFFER);
      await expect(said).toContainText("No lives left. Your score is 600.");
      await expect(said).toContainText("30 seconds to decide.");
      await expect(focused).toHaveText("No lives left");
      await page.keyboard.press("Tab");
      await expect(focused).toHaveText("Continue with 1 life");
      await page.keyboard.press("Enter");
      await expect.poll(() => count("purchase.request")).toBe(1);
      await show({ ...LOST, step: 901, lives: 1 });
      await expect(said).toHaveText("The run goes on.");

      await end("completed", 2100, 875);
      await expect(said).toContainText("You made it through! 2100 of 2400 points.");
      await expect(focused).toHaveText("You made it through!");
      await page.keyboard.press("Tab");
      await expect(focused).toHaveText("Ask for another attempt");
    });

    for (const theme of ["dark", "light"] as const) {
      for (const [name, title, reach] of SCREENS) {
        test(`and nothing is found by the check of ${name}, ${theme}`, async ({ page }) => {
          const host = await openInStandIn(page, {
            mode: "paid",
            preferences: { ...DARK, theme, reducedMotion: true },
          });
          if (name !== "the start") {
            await page.keyboard.press("ArrowLeft");
            await host.show(MIDDLE);
          }
          await reach(host);
          await expect(host.game.getByRole("heading", { name: title })).toBeVisible();
          expect(await findAccessibilityViolations(page)).toEqual([]);
        });
      }
    }
  },
);

import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { expect, test } from "@playwright/test";

import { type HostStandIn, openInStandIn, PREFERENCES } from "./host-stand-in.ts";
import { COMPLETED, MISMATCH, OUT_OF_MISMATCHES, PAIR } from "./views.ts";

/** Each with a text that shows that it is there. */
const SCREENS: readonly (readonly [string, string, (host: HostStandIn) => Promise<void>])[] = [
  ["the start", "Open two cards. Equal ones are a pair.", async () => undefined],
  ["a mismatch", "No match. Open the next card.", (host) => host.show(MISMATCH)],
  [
    "an interruption",
    "The time stands still. The game goes on by itself.",
    async (host) => {
      await host.show(PAIR);
      await host.emit("play.paused", { reason: "connection", remainingMs: 60_000 });
    },
  ],
  [
    "the offer of a continue",
    "Your score is 250.",
    async (host) => {
      await host.show(OUT_OF_MISMATCHES);
      await host.emit("play.continue_offered", { remainingMs: 30_000, continuesLeft: 3 });
    },
  ],
  [
    "the result",
    "Score 820",
    async (host) => {
      await host.show(COMPLETED);
      await host.end("completed", 820);
    },
  ],
];

// [test:memory-grid/sc-003#1]
test.describe("The check for accessibility finds nothing in any view and theme", () => {
  for (const theme of ["light", "dark"] as const) {
    for (const [name, text, reach] of SCREENS) {
      test(`${name}, ${theme}`, async ({ page }) => {
        const host = await openInStandIn(page, {
          mode: "paid",
          // A card in the middle of its movement would be measured with a wrong size.
          preferences: { ...PREFERENCES, theme, reducedMotion: true },
        });
        await expect(host.game.getByRole("grid")).toBeVisible();
        await reach(host);
        await expect(host.game.getByText(text, { exact: true }).first()).toBeVisible();
        await host.game.getByText("Quests and achievements", { exact: true }).click();
        expect(await findAccessibilityViolations(page)).toEqual([]);
      });
    }
  }
});

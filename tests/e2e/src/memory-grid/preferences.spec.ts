import { expect, test } from "@playwright/test";

import { cardOf, openInStandIn, PREFERENCES } from "./host-stand-in.ts";
import { FIRST_CARD, MISMATCH, PAIR, START } from "./views.ts";

/** The time in which a change has to be visible. */
const timeout = 1000;

/** Counts the tones of the game instead of playing them. */
const TONE_COUNTER = `
  window.tones = 0;
  const { start } = OscillatorNode.prototype;
  OscillatorNode.prototype.start = function (...rest) {
    window.tones += 1;
    return start.apply(this, rest);
  };
`;

// [test:memory-grid/fr-015#1]
test("Theme, sound and motion follow the platform during an attempt", async ({ page }) => {
  await page.addInitScript(TONE_COUNTER);
  const host = await openInStandIn(page, { preferences: { ...PREFERENCES, theme: "dark" } });
  const { game } = host;
  const body = game.locator("body");
  const tones = () => body.evaluate(() => Reflect.get(window, "tones"));
  await expect(cardOf(game, 1)).toBeVisible();
  await expect(body).toHaveCSS("color", "rgb(246, 234, 214)");

  await cardOf(game, 1).click();
  await host.show(FIRST_CARD);
  await expect(cardOf(game, 1)).toHaveAccessibleName("Row 1, column 1: Sheep, open");
  await expect(cardOf(game, 1).locator(".side")).toHaveCSS("animation-name", "turn");
  expect(await tones()).toBe(0);

  await host.emit("preferences.changed", {
    ...PREFERENCES,
    theme: "light",
    sound: true,
    reducedMotion: true,
  });
  await expect(body).toHaveCSS("color", "rgb(59, 42, 32)", { timeout });
  await expect(cardOf(game, 1).locator(".side")).toHaveCSS("animation-name", "none", { timeout });
  await expect(cardOf(game, 1)).toHaveAccessibleName("Row 1, column 1: Sheep, open");
  await host.show(MISMATCH);
  await expect.poll(tones, { timeout }).toBeGreaterThan(0);
  await expect(cardOf(game, 6).locator(".side")).toHaveCSS("animation-name", "none");

  await host.emit("preferences.changed", PREFERENCES);
  const before = await tones();
  await host.show(PAIR);
  await expect(cardOf(game, 2)).toHaveAccessibleName("Row 1, column 2: Ball of yarn, found");
  expect(await tones()).toBe(before);
  // Nothing of this was a message about the attempt.
  expect(host.selections()).toHaveLength(1);
});

// [test:memory-grid/fr-015-language#1]
test("The platform sets the language de", async ({ page }) => {
  const host = await openInStandIn(page, {
    preferences: { ...PREFERENCES, locale: "de" },
    onReady: ({ start }) => start(START),
  });
  await expect(cardOf(host.game, 1)).toHaveAccessibleName("Row 1, column 1: face down");
  await expect(host.game.locator("html")).toHaveAttribute("lang", "en");
});

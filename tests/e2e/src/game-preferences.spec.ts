import { expect, test } from "@knit-arcade/browser/player";
import { PLAYABLE } from "@knit-arcade/browser/registry";
import { storePreferences } from "@knit-arcade/browser/shell";
import type { Page } from "@playwright/test";

import { gameIn, standInForGameServer } from "./play-stand-ins.ts";

const told = (page: Page) => gameIn(page).getByLabel("Preferences of the visitor");
const describePreferences = (preferences: object): string => JSON.stringify(preferences);

// [test:game-integration/fr-017#1]
test("The preferences reach the game after each handshake, and within 1 second after a change", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await storePreferences(page, { sound: false });
  await standInForGameServer(page);
  await page.goto(`/play/${PLAYABLE}`);
  const first = { locale: "en", theme: "light", sound: false, reducedMotion: false };
  await expect(told(page)).toHaveText(describePreferences(first));

  await page.emulateMedia({ colorScheme: "dark" });
  await expect(told(page)).toHaveText(describePreferences({ ...first, theme: "dark" }), {
    timeout: 1000,
  });
  const dark = { ...first, theme: "dark", reducedMotion: true };
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(told(page)).toHaveText(describePreferences(dark), { timeout: 1000 });

  // The game is loaded again in its frame, and shakes hands a second time.
  const frame = page.frames().find((candidate) => candidate !== page.mainFrame());
  await frame?.evaluate(() => location.reload());
  await expect(told(page)).toHaveText(describePreferences(dark));

  // Where a visitor chooses, the choice wins over the device.
  await storePreferences(page, { sound: true, theme: "light", motion: "reduced" });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(`/en-XA/play/${PLAYABLE}`);
  const chosen = { locale: "en-XA", theme: "light", sound: true, reducedMotion: true };
  await expect(told(page)).toHaveText(describePreferences(chosen));
});

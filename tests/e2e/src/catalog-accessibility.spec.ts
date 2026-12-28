import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { showPictures } from "@knit-arcade/browser/games";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { open, readOverflow } from "@knit-arcade/browser/shell";
import type { Page } from "@playwright/test";

import {
  answerAchievements,
  answerPlayer,
  answerRanking,
  answerTournaments,
  ranking,
} from "./game-stand-ins.ts";

const PAGES = ["/games", "/games?category=puzzles", "/games/yarn-chase", "/games/old-scarf"];

async function fillSections(page: Page): Promise<void> {
  await showPictures(page);
  await answerRanking(page, "yarn-chase", ranking(10));
  await answerAchievements(page, ["Fast Fingers", "Long Thread"], 37);
  await answerTournaments(page, [{ name: "Weekend of yarn", endsInMinutes: 60 }]);
}

/** Waits for the parts that the page loads by itself. */
async function openFilled(page: Page, path: string): Promise<void> {
  await open(page, path);
  if (!path.endsWith("yarn-chase")) return;
  await expect(page.getByText("Weekend of yarn")).toBeVisible();
  await expect(page.getByText("37 of 100").first()).toBeVisible();
  await expect(page.getByText("MossyOtter1000")).toBeVisible();
}

// [test:game-catalog/sc-002#1]
test.describe("Catalog and page of a game have no accessibility violation in both themes", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`in the ${colorScheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await fillSections(page);
      const width = await page.evaluate(() => innerWidth);
      // The check takes a control for too small while the bar at the bottom covers a part of it.
      await page.setViewportSize({ width, height: 4000 });
      for (const path of PAGES) {
        await openFilled(page, path);
        expect(await findAccessibilityViolations(page), path).toEqual([]);
      }
      await registerPlayer(page);
      await answerPlayer(page, { beads: 60 });
      await openFilled(page, "/games/yarn-chase");
      await expect(page.getByRole("radio", { name: "100 beads" })).toBeDisabled();
      expect(await findAccessibilityViolations(page), "for a player").toEqual([]);
    });
  }
});

// [test:game-catalog/sc-002-narrow#1]
test("Catalog and page of a game are used at a width of 320 pixels", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await fillSections(page);
  for (const path of PAGES) {
    await openFilled(page, path);
    expect(await readOverflow(page), path).toBe(0);
  }
  await open(page, "/games");
  await page.getByRole("link", { name: "Yarn Chase" }).click();
  await registerPlayer(page);
  await answerPlayer(page, { beads: 60 });
  await openFilled(page, "/games/yarn-chase");
  await page.getByRole("radio", { name: "50 beads" }).check();
  expect(await readOverflow(page)).toBe(0);
  await page.getByRole("button", { name: "Play with this stake" }).click();
  await expect(page).toHaveURL("/play/yarn-chase");
});

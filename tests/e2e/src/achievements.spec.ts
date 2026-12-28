import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { calm, disturb } from "@knit-arcade/browser/api-proxy";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { open, readOverflow, showEverything } from "@knit-arcade/browser/shell";
import type { Page } from "@playwright/test";

import { giveProgress, publishAchievement, REGULAR, WARMING_UP } from "./achievements.ts";

const section = (page: Page) =>
  page.getByRole("main").getByRole("region", { name: "Achievements", exact: true });
const card = (page: Page, title: string) =>
  section(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { level: 3, name: title, exact: true }) });
const choice = (page: Page) => section(page).getByRole("combobox", { name: "Game" });

async function expectAccessible(page: Page): Promise<void> {
  await showEverything(page);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    expect(await findAccessibilityViolations(page)).toEqual([]);
  }
}

/** The season before the present one, and an instant in it. */
function findLastSeason(): { readonly id: string; readonly instant: Date } {
  const now = new Date();
  const instant = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15, 12));
  return { id: instant.toISOString().slice(0, 7), instant };
}

test.describe("The achievements on the page of rewards", () => {
  let achievement: Awaited<ReturnType<typeof publishAchievement>>;
  test.beforeAll(async () => {
    achievement = await publishAchievement("Yarn Catcher", "yarn-chase");
  });
  test.afterEach(calm);
  test.afterAll(() => achievement[Symbol.asyncDispose]());

  // [test:achievements/fr-014-page#1]
  test("A player reads the list on the page of rewards", async ({ page }) => {
    const email = await registerPlayer(page);
    const unlocked = new Date("2026-12-26T18:22:10.000Z");
    await giveProgress(email, {
      achievementId: WARMING_UP,
      period: "permanent",
      value: 37,
      tiers: { bronze: unlocked },
    });
    const past = findLastSeason();
    await giveProgress(email, {
      achievementId: REGULAR,
      period: past.id,
      value: 6,
      tiers: { bronze: past.instant },
    });
    await open(page, "/rewards");
    const warmingUp = card(page, "Warming Up");
    await expect(warmingUp).toContainText("Finish paid games.");
    await expect(warmingUp).toContainText("37 of 100 paid games");
    const bar = warmingUp.getByRole("progressbar", { name: "Way to Silver" });
    await expect(bar).toHaveAttribute("value", "37");
    await expect(bar).toHaveAttribute("max", "100");
    const tiers = warmingUp.getByRole("listitem");
    await expect(tiers).toHaveCount(3);
    await expect(tiers.nth(0)).toContainText("Bronze 10, unlocked");
    await expect(tiers.nth(0).locator("time")).toHaveAttribute("datetime", unlocked.toISOString());
    await expect(tiers.nth(0)).toContainText("100 stitches, 100 XP");
    await expect(tiers.nth(1)).toHaveText("Silver 100300 stitches, 250 XP");
    await expect(tiers.nth(2)).toContainText("1,000 stitches, stitch booster for 24 hours, 500 XP");
    await expect(warmingUp).toContainText("Counts since");

    // The present season starts again, and the one before is over but not lost.
    const [present, ended] = [card(page, "Regular").first(), card(page, "Regular").last()];
    await expect(present).toContainText("0 of 5 days");
    await expect(present).toContainText("The season ends:");
    await expect(ended).toContainText("Ended");
    await expect(ended).toContainText("Bronze 5, unlocked");
    await expect(ended).not.toContainText("Silver");
    await expect(ended.getByRole("progressbar")).toHaveCount(0);
    await expectAccessible(page);

    // The server knows everything already, so it is there without scripts, and nobody else gets it.
    const answer = await page.request.get("/rewards");
    expect(answer.headers()["cache-control"]).toBe("private, no-store");
    expect(await answer.text()).toContain("37 of 100 paid games");
  });

  // [test:achievements/fr-014-loading#1]
  test("The section waits for its data and then shows it", async ({ page }) => {
    await registerPlayer(page);
    await disturb("/v1/achievements", "wait");
    await open(page, "/rewards");
    await expect(section(page)).toContainText("Loading");
    // Nothing else on the page waits for it.
    await expect(page.getByRole("button", { name: /^Claim / })).toBeVisible();
    await disturb("/v1/achievements", "fail");
    await open(page, "/rewards");
    await expect(section(page)).toContainText("The arcade cannot reach this part at the moment.");
    await calm();
    await section(page).getByRole("button", { name: "Try again" }).click();
    await expect(card(page, "Warming Up")).toContainText("0 of 10 paid games");
  });

  // [test:achievements/fr-014-keyboard#1]
  test("The list is read and narrowed with the keyboard alone", async ({ page }) => {
    await registerPlayer(page);
    await open(page, "/rewards");
    await expect(card(page, "Yarn Catcher")).toContainText("Counts only games of Yarn Chase.");
    await expect(card(page, "Warming Up")).toBeVisible();
    await expect(async () => {
      await page.keyboard.press("Tab");
      await expect(choice(page)).toBeFocused({ timeout: 100 });
    }).toPass({ intervals: [0] });
    await page.keyboard.type("Yarn");
    await expect(choice(page)).toHaveValue("yarn-chase");
    await expect(card(page, "Yarn Catcher")).toBeVisible();
    await expect(section(page).getByRole("heading", { level: 3 })).toHaveCount(1);
    await page.keyboard.press("ArrowUp");
    await expect(card(page, "Warming Up")).toBeVisible();
  });

  // [test:achievements/fr-014-phone#1]
  test("The list fits a phone without scrolling sideways", async ({ page }) => {
    await registerPlayer(page);
    await page.setViewportSize({ width: 320, height: 800 });
    await open(page, "/rewards");
    await expect(card(page, "Warming Up")).toBeVisible();
    expect(await readOverflow(page)).toBe(0);
    expect((await choice(page).boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await expectAccessible(page);
  });
});

// [test:achievements/fr-017#1]
test("A guest sees goals without progress and a way to sign in", async ({ page }) => {
  await open(page, "/rewards");
  await expect(section(page)).toContainText("Achievements belong to an account.");
  const warmingUp = card(page, "Warming Up");
  await expect(warmingUp).toContainText("Bronze 10");
  await expect(warmingUp).toContainText("100 stitches, 100 XP");
  await expect(card(page, "Climber")).toContainText("The season ends:");
  await expect(section(page).getByRole("progressbar")).toHaveCount(0);
  await expect(section(page)).not.toContainText(/unlocked|\d of \d/);
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "Create an account" })).toBeVisible();
  await main.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/sign-in\?to=/);
});

test("The page of a game shows only its achievements", async ({ page }) => {
  await using achievement = await publishAchievement("Yarn Catcher", "yarn-chase");
  const email = await registerPlayer(page);
  await giveProgress(email, {
    achievementId: achievement.id,
    period: "permanent",
    value: 12,
    tiers: { bronze: new Date() },
  });
  await open(page, "/games/yarn-chase");
  await expect(section(page).getByRole("heading", { level: 3 })).toHaveText(["Yarn Catcher"]);
  await expect(section(page)).toContainText("12 of 100 paid games");
  await open(page, "/games/button-pairs");
  await expect(section(page)).toContainText("This game has no achievements.");
});

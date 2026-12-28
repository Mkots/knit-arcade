import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { calm, disturb } from "@knit-arcade/browser/api-proxy";
import { storePastSession } from "@knit-arcade/browser/past-sessions";
import {
  createEmail,
  expect,
  followAccountMenu,
  registerPlayer,
  sendCredentials,
  test,
} from "@knit-arcade/browser/player";
import { open, readOverflow, showEverything } from "@knit-arcade/browser/shell";
import type { SessionProgress } from "@knit-arcade/contracts";
import type { Page } from "@playwright/test";

import { giveXp } from "./experience.ts";

const progress = (page: Page) => page.getByRole("region", { name: "This season" });
const group = (page: Page, range: string) =>
  progress(page).locator("details", { hasText: `Levels ${range}` });
const level = (page: Page, number: number) =>
  progress(page)
    .getByRole("listitem")
    .filter({ has: page.getByText(`Level ${number}`, { exact: true }) });
const source = (page: Page, name: string) =>
  progress(page)
    .locator("dl > div")
    .filter({ has: page.getByText(name, { exact: true }) })
    .getByRole("definition");

/** 1250 XP from every kind of source but two. */
const giveLevel5 = (email: string): Promise<void> =>
  giveXp(
    email,
    ["session", 850],
    ["active_day", 50],
    ["quest", 50],
    ["quest", 50],
    ["achievement_tier", 250],
  );

async function expectAccessible(page: Page): Promise<void> {
  await showEverything(page);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    expect(await findAccessibilityViolations(page)).toEqual([]);
  }
}

// [test:progression/fr-019#1]
test.describe("The progress of a player", () => {
  test("A player with 1250 XP sees level 5, 150 of 400 XP, all rewards and the sum of each source", async ({
    page,
  }) => {
    const email = await registerPlayer(page);
    await giveLevel5(email);
    await open(page, "/rewards");
    await page.getByRole("main").getByRole("link", { name: "Look at your progress" }).click();
    await expect(page).toHaveURL("/progress");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Progress");
    const month = new Intl.DateTimeFormat("en", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date());
    for (const text of [
      `1,250 XP in ${month}`,
      "150 of 400 XP to level 6",
      "250 XP are missing.",
      "The next reward: 50 beads",
    ]) {
      await expect(progress(page)).toContainText(text);
    }
    const bar = progress(page).getByRole("progressbar", { name: "Way to level 6" });
    await expect(bar).toHaveAttribute("value", "150");
    await expect(bar).toHaveAttribute("max", "400");
    for (const [name, xp] of [
      ["Paid games", "850 XP"],
      ["Active days", "50 XP"],
      ["Daily quests", "100 XP"],
      ["Achievements", "250 XP"],
      ["Tournaments you took part in", "0 XP"],
      ["Places in tournaments", "0 XP"],
    ] as const) {
      await expect(source(page, name)).toHaveText(xp);
    }

    // The group of the next level is open already.
    await expect(level(page, 6)).toContainText("Not reached yet. From 1,500 XP");
    await expect(level(page, 10)).toContainText("Running Stitch");
    await expect(level(page, 5)).toBeHidden();
    await group(page, "2 to 5").locator("summary").click();
    await expect(level(page, 2)).toContainText("Received");
    await expect(level(page, 5)).toContainText(
      "50 beads, XP booster for 24 hours, Bobbin Hedgehog",
    );
    await expect(level(page, 5)).toContainText("Received");
    const picture = level(page, 5).getByRole("img");
    await expect(picture).toHaveAccessibleName("A hedgehog with a red bobbin stuck in its spines");
    await picture.scrollIntoViewIfNeeded();
    await expect(picture).toHaveJSProperty("complete", true);
    await expect(picture).not.toHaveJSProperty("naturalWidth", 0);
    await expect(progress(page).locator("details li")).toHaveCount(59);
    await expectAccessible(page);

    // The server knows everything already, so it is there without scripts, and nobody else gets it.
    const answer = await page.request.get("/progress");
    expect(answer.headers()["cache-control"]).toBe("private, no-store");
    expect(await answer.text()).toContain("150 of 400 XP to level 6");
  });

  test("The page works on a phone without scrolling sideways", async ({ page }) => {
    const email = await registerPlayer(page);
    await giveLevel5(email);
    await page.setViewportSize({ width: 320, height: 800 });
    await open(page, "/progress");
    await group(page, "56 to 60").locator("summary").click();
    await expect(level(page, 60)).toBeVisible();
    expect(await readOverflow(page)).toBe(0);
    for (const summary of await progress(page).locator("summary").all()) {
      expect((await summary.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    await expectAccessible(page);
  });

  test("All levels are reached with 97,350 XP", async ({ page }) => {
    const email = await registerPlayer(page);
    await giveXp(email, ["session", 98_000]);
    await open(page, "/progress");
    await expect(progress(page)).toContainText("Level 60");
    await expect(progress(page)).toContainText("You have reached all levels of this season.");
    await expect(progress(page).getByRole("progressbar")).toHaveCount(0);
  });
});

// [test:progression/fr-019-empty#1]
test("A player without XP sees level 1, 0 of 200 XP and what gives XP", async ({ page }) => {
  await registerPlayer(page);
  await followAccountMenu(page, "Progress");
  await expect(progress(page)).toContainText("Level 1");
  await expect(progress(page)).toContainText("0 of 200 XP to level 2");
  await expect(progress(page)).toContainText("This is what gives you some:");
  await expect(progress(page)).toContainText("1 XP for each bead you spend on a game");
  await expect(progress(page)).toContainText("50 XP for the first paid game of each day");
  await expect(level(page, 2)).toContainText("50 beads");
});

// [test:progression/fr-019-guest#1]
test("A guest is asked to sign in and sees no progress", async ({ page }) => {
  let isAsked = false;
  await page.route("**/api/v1/progression*", async (route) => {
    isAsked = true;
    await route.continue();
  });
  await open(page, "/progress");
  const main = page.getByRole("main");
  await expect(main).toContainText("Progress belongs to an account.");
  await expect(main).not.toContainText(/level \d/i);
  await expect(main.getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    /^\/sign-in\?to=/,
  );
  expect(isAsked).toBe(false);
  expect((await page.request.get("/api/v1/progression")).status()).toBe(401);
  await main.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Create an account");
  await sendCredentials(page, { email: createEmail() });
  await expect(page).toHaveURL("/progress");
  await expect(progress(page)).toContainText("Level 1");
});

// [test:progression/fr-019-keyboard#1]
test("The levels and their rewards are reachable with the keyboard alone", async ({ page }) => {
  await registerPlayer(page);
  await open(page, "/progress");
  await expect(level(page, 60)).toBeHidden();
  const last = group(page, "56 to 60").locator("summary");
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(last).toBeFocused({ timeout: 100 });
  }).toPass({ intervals: [0] });
  await page.keyboard.press("Enter");
  await expect(level(page, 60)).toContainText("XP booster for 24 hours");
  await page.keyboard.press("Enter");
  await expect(level(page, 60)).toBeHidden();
});

test.describe("A platform with a problem", () => {
  test.afterEach(calm);

  // [test:progression/fr-019-unavailable#1]
  test("The progress cannot be read, and the page offers another try", async ({ page }) => {
    await registerPlayer(page);
    await disturb("/v1/progression", "fail");
    await open(page, "/progress");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Progress");
    await expect(progress(page)).toContainText("The arcade cannot reach this part at the moment.");
    await calm();
    await progress(page).getByRole("button", { name: "Try again" }).click();
    await expect(progress(page)).toContainText("0 of 200 XP to level 2");
  });
});

// [test:progression/fr-020#1]
test("The result of a session names XP, booster, active day and the new level with its reward as text", async ({
  page,
}) => {
  const email = await registerPlayer(page);
  const store = (progression: SessionProgress) =>
    storePastSession(email, { effects: { loyalty: null, progression, tournament: null } });
  const rich = await store({
    xp: 1112,
    boosted: true,
    activeDayXp: 50,
    levels: [
      { level: 4, beads: 50, booster: false, item: null },
      {
        level: 5,
        beads: 50,
        booster: true,
        item: { name: { en: "Bobbin Hedgehog" }, compensated: true },
      },
    ],
  });
  const plain = await store({ xp: 75, boosted: false, activeDayXp: 0, levels: [] });

  await open(page, `/sessions/${rich}`);
  const details = page.getByRole("region", { name: "How it went" });
  await expect(details).toContainText("You gained 1,112 XP, with your booster.");
  await expect(details).toContainText("50 XP more for your first paid game of the day.");
  await expect(details).toContainText("You reached level 4!50 beads");
  await expect(details).toContainText("You reached level 5!50 beadsXP booster for 24 hours");
  await expect(details).toContainText("Stitches for Bobbin Hedgehog, which you owned already");
  await expectAccessible(page);

  await open(page, `/sessions/${plain}`);
  await expect(details).toContainText("You gained 75 XP.");
  await expect(details).not.toContainText(/booster|of the day|reached/);
  await details.getByRole("link", { name: "Look at your progress" }).click();
  await expect(page).toHaveURL("/progress");
});

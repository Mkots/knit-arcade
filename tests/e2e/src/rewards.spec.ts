import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { calm, disturb } from "@knit-arcade/browser/api-proxy";
import {
  createEmail,
  expect,
  registerPlayer,
  sendCredentials,
  test,
} from "@knit-arcade/browser/player";
import { open, readOverflow } from "@knit-arcade/browser/shell";

import {
  answerCalendar,
  calendar,
  CALENDAR,
  CLAIM,
  dayCard,
  describeCalendar,
  describeRefusal,
  goToRewards,
  notice,
} from "./rewards.ts";

// [test:daily-rewards/fr-010#1]
test.describe("The calendar", () => {
  test("shows the reward and the state of each day in words, and both ends", async ({ page }) => {
    await registerPlayer(page);
    await answerCalendar(page, describeCalendar);
    await goToRewards(page);
    await expect(calendar(page).getByRole("listitem")).toHaveCount(31);
    for (const [name, reward, state, button] of [
      ["January 2", "48 stitches", "Before you joined", undefined],
      ["January 4", "56 stitches", "Claimed", undefined],
      ["January 5", "60 stitches", "Bought back", undefined],
      [
        "January 7",
        "68 stitches",
        "Missed, costs 336 stitches",
        "Buy back January 7 for 336 stitches",
      ],
      ["January 10", "80 stitches", "Available today", "Claim January 10"],
      ["January 14", "96 stitches", "Upcoming", undefined],
    ] as const) {
      const card = dayCard(page, name);
      await expect(card.getByText(reward, { exact: true })).toBeVisible();
      await expect(card.getByText(state, { exact: true })).toBeVisible();
      const buttons = card.getByRole("button");
      await expect(buttons).toHaveCount(button === undefined ? 0 : 1);
      if (button !== undefined) await expect(buttons).toHaveAccessibleName(button);
    }
    await expect(dayCard(page, "January 7")).toContainText("XP booster for 24 hours");
    await expect(dayCard(page, "January 14")).toContainText("Stitch booster for 24 hours");
    await expect(dayCard(page, "January 10")).toHaveAttribute("aria-current", "date");
    await expect(calendar(page)).toContainText("Calendar of January 2027");
    await expect(calendar(page)).toContainText("You have 400 stitches.");
    await expect(calendar(page).locator('time[datetime="2027-01-11T00:00:00.000Z"]')).toBeVisible();
    await expect(calendar(page).locator('time[datetime="2027-02-01T00:00:00.000Z"]')).toBeVisible();
  });

  test("lets a player claim today at the real platform", async ({ page }) => {
    await registerPlayer(page);
    const { rewardOfToday, name } = describeToday();
    await open(page, "/rewards");
    const card = dayCard(page, name);
    await card.getByRole("button", { name: `Claim ${name}` }).click();
    await expect(notice(page, `You received ${rewardOfToday} stitches`)).toBeVisible();
    await expect(card.getByText("Claimed", { exact: true })).toBeFocused();
    await expect(card.getByRole("button")).toHaveCount(0);
    await expect(calendar(page)).toContainText(`You have ${rewardOfToday} stitches.`);
    await expect(page.getByRole("banner")).toContainText(`${rewardOfToday} stitches`);

    // The server knows everything already, so it is there without scripts.
    const answer = await page.request.get("/rewards");
    expect(answer.headers()["cache-control"]).toBe("private, no-store");
    expect(await answer.text()).toContain("Claimed</p>");
  });

  test("repeats a claim whose answer was lost with the same key", async ({ page }) => {
    await registerPlayer(page);
    const { rewardOfToday, name } = describeToday();
    const keys: (string | null)[] = [];
    await page.route(CLAIM, async (route) => {
      keys.push(await route.request().headerValue("idempotency-key"));
      if (keys.length > 1) return route.continue();
      // The platform grants the reward, but the browser never learns it.
      await route.fetch();
      return route.abort();
    });
    await open(page, "/rewards");
    await page.getByRole("button", { name: `Claim ${name}` }).click();
    await expect(notice(page, `You received ${rewardOfToday} stitches`)).toBeVisible();
    await expect(calendar(page)).toContainText(`You have ${rewardOfToday} stitches.`);
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });

  test("moves on when the day ends, and says so after a claim that came too late", async ({
    page,
  }) => {
    await registerPlayer(page);
    let answer = describeCalendar();
    await answerCalendar(page, () => answer);
    await page.route(CLAIM, async (route) => {
      answer = describeCalendar({ today: 11 });
      await route.fulfill(describeRefusal(409, "day_not_available"));
    });
    await goToRewards(page);
    await page.getByRole("button", { name: "Claim January 10" }).click();
    await expect(notice(page, "A new day has started")).toBeVisible();
    await expect(dayCard(page, "January 10")).toContainText("Missed, costs 160 stitches");
    await expect(page.getByRole("button", { name: "Claim January 11" })).toBeVisible();

    // Without a claim, the page asks again at the end of the day.
    answer = describeCalendar({ today: 11, now: "2027-01-11T23:59:58.500Z" });
    await page.getByRole("button", { name: "Claim January 11" }).waitFor();
    await navigateAway(page);
    await goToRewards(page);
    await expect(page.getByRole("button", { name: "Claim January 11" })).toBeVisible();
    answer = describeCalendar({ today: 12 });
    await expect(page.getByRole("button", { name: "Claim January 12" })).toBeVisible();
  });
});

/** To the lobby. Its data load first, and the old page stays until then. */
async function navigateAway(page: Parameters<typeof goToRewards>[0]): Promise<void> {
  await page.getByRole("link", { name: "Knit Arcade" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Knit Arcade");
}

function describeToday() {
  const now = new Date();
  const name = new Intl.DateTimeFormat("en", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(now);
  return { name, rewardOfToday: 40 + 4 * now.getUTCDate() };
}

test.describe("A platform with a problem", () => {
  test.afterEach(calm);

  // [test:daily-rewards/fr-010-loading#1]
  test("lets a placeholder stand for the calendar", async ({ page }) => {
    await registerPlayer(page);
    await disturb("/v1/calendar", "wait");
    const release = Promise.withResolvers<void>();
    await page.route(CALENDAR, async (route) => {
      await release.promise;
      await route.fulfill({ json: describeCalendar() });
    });
    await page.goto("/rewards");
    await expect(calendar(page).locator('[aria-busy="true"]')).toContainText("Loading…");
    // The rest of the page works meanwhile.
    await expect(page.getByRole("region", { name: "Your boosters" })).toContainText(
      "Not boosted now",
    );
    release.resolve();
    await expect(dayCard(page, "January 10")).toBeVisible();
    await expect(calendar(page).locator('[aria-busy="true"]')).toHaveCount(0);
  });

  // [test:daily-rewards/fr-010-unavailable#1]
  test("lets the calendar say so, and offer another try", async ({ page }) => {
    await registerPlayer(page);
    await disturb("/v1/calendar", "fail");
    await open(page, "/rewards");
    await expect(calendar(page)).toContainText("The arcade cannot reach this part at the moment.");
    await expect(page.getByRole("region", { name: "Your boosters" })).toContainText(
      "Not boosted now",
    );
    await calm();
    await calendar(page).getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("button", { name: /^Claim / })).toBeVisible();
  });
});

// [test:daily-rewards/fr-010-phone#1]
test("The whole month can be used at 320 pixels", async ({ page }) => {
  await registerPlayer(page);
  await answerCalendar(page, describeCalendar);
  // Higher than the page, because a control below the bar at the bottom counts as too small.
  await page.setViewportSize({ width: 320, height: 8000 });
  await goToRewards(page);
  await expect(calendar(page).getByRole("listitem")).toHaveCount(31);
  expect(await readOverflow(page)).toBe(0);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    expect(await findAccessibilityViolations(page)).toEqual([]);
  }
  const buttons = calendar(page).getByRole("button");
  await expect(buttons).toHaveCount(6);
  for (const button of await buttons.all()) {
    const box = await button.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  await page.getByRole("button", { name: "Buy back January 7 for 336 stitches" }).click();
  await expect(page.getByRole("dialog", { name: "Buy back January 7?" })).toBeInViewport({
    ratio: 1,
  });
  expect(await readOverflow(page)).toBe(0);
});

// [test:daily-rewards/fr-003-guest#1]
test("A guest is led to the sign-in and the registration, and comes back", async ({ page }) => {
  let isAsked = false;
  await page.route(CALENDAR, async (route) => {
    isAsked = true;
    await route.continue();
  });
  await open(page, "/rewards");
  const main = page.getByRole("main");
  await expect(main).toContainText("The calendar belongs to an account.");
  await expect(main.getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    /^\/sign-in\?to=/,
  );
  await expect(main.getByRole("button")).toHaveCount(0);
  expect(isAsked).toBe(false);
  await main.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Create an account");
  await sendCredentials(page, { email: createEmail() });
  await expect(page).toHaveURL("/rewards");
  await expect(page.getByRole("button", { name: /^Claim / })).toBeVisible();
});

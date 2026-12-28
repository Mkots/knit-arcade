import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { receivedDaySchema } from "@knit-arcade/contracts";
import type { Page } from "@playwright/test";

import {
  answerCalendar,
  BUY_BACK,
  calendar,
  dayCard,
  describeCalendar,
  describeRefusal,
  goToRewards,
  notice,
} from "./rewards.ts";

const OPEN = "Buy back January 7 for 336 stitches";
const CONFIRM = "Buy back for 336 stitches";
const dialog = (page: Page) => page.getByRole("dialog", { name: "Buy back January 7?" });
const confirmation = (page: Page) => dialog(page).getByRole("button", { name: CONFIRM });

const RECEIVED = receivedDaySchema.strict().parse({
  day: "2027-01-07",
  way: "bought_back",
  price: 336,
  reward: {
    stitches: 68,
    booster: {
      kind: "xp",
      startsAt: "2027-01-10T09:31:00.000Z",
      endsAt: "2027-01-11T09:31:00.000Z",
    },
  },
});

/** A platform that sells the 7th once. Returns the keys of all requests. */
async function sellDay(page: Page): Promise<(string | null)[]> {
  const keys: (string | null)[] = [];
  let answer = describeCalendar();
  await answerCalendar(page, () => answer);
  await page.route(BUY_BACK, async (route) => {
    expect(new URL(route.request().url()).pathname).toContain("/2027-01-07/");
    keys.push(await route.request().headerValue("idempotency-key"));
    answer = describeCalendar({
      stitchBalance: 132,
      days: { 7: { state: "bought_back", price: null } },
    });
    await route.fulfill({ status: 201, json: RECEIVED });
  });
  return keys;
}

// [test:daily-rewards/fr-009#1]
test.describe("Before a day is bought back", () => {
  test("a player sees price, reward and balance, and can cancel or confirm", async ({ page }) => {
    await registerPlayer(page);
    const keys = await sellDay(page);
    await goToRewards(page);
    await page.getByRole("button", { name: OPEN }).click();
    await expect(dialog(page).getByRole("definition")).toHaveText([
      "336 stitches",
      "68 stitchesXP booster for 24 hours",
      "400 stitches",
    ]);
    await dialog(page).getByRole("button", { name: "Close" }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(page.getByRole("button", { name: OPEN })).toBeFocused();
    expect(keys).toEqual([]);
    await expect(calendar(page)).toContainText("You have 400 stitches.");

    await page.getByRole("button", { name: OPEN }).click();
    await confirmation(page).click();
    await expect(dialog(page)).toBeHidden();
    await expect(
      notice(page, "You received 68 stitches and a booster: XP booster for 24 hours."),
    ).toBeVisible();
    await expect(dayCard(page, "January 7")).toContainText("Bought back");
    await expect(calendar(page)).toContainText("You have 132 stitches.");
    expect(keys).toHaveLength(1);
  });

  test("a player can open the question again before the browser says that it was closed", async ({
    page,
  }) => {
    await registerPlayer(page);
    await sellDay(page);
    await goToRewards(page);
    const open = page.getByRole("button", { name: OPEN });
    await open.click();
    await expect(dialog(page)).toBeVisible();
    // Both in one task, so that the event about the first dialog comes after the second one was asked for.
    await open.evaluate((button: HTMLElement) => {
      document.querySelector<HTMLDialogElement>("dialog[open]")?.close();
      button.click();
    });
    await expect(dialog(page)).toBeVisible();
    await dialog(page).getByRole("button", { name: "Close" }).click();
    await expect(dialog(page)).toBeHidden();
  });

  test("a player with too few stitches sees how many are missing", async ({ page }) => {
    await registerPlayer(page);
    await answerCalendar(page, () => describeCalendar({ stitchBalance: 335 }));
    await goToRewards(page);
    await page.getByRole("button", { name: OPEN }).click();
    await expect(dialog(page)).toContainText("You need 1 stitch more.");
    await expect(dialog(page).getByRole("button")).toHaveText(["Close"]);
  });

  test("a player whose stitches are gone meanwhile learns it", async ({ page }) => {
    await registerPlayer(page);
    let answer = describeCalendar();
    await answerCalendar(page, () => answer);
    await page.route(BUY_BACK, async (route) => {
      answer = describeCalendar({ stitchBalance: 100 });
      await route.fulfill(describeRefusal(409, "insufficient_balance"));
    });
    await goToRewards(page);
    await page.getByRole("button", { name: OPEN }).click();
    await confirmation(page).click();
    await expect(dialog(page).getByRole("status")).toHaveText(
      "You do not have enough stitches for this day.",
    );
    await expect(dialog(page)).toContainText("You need 236 stitches more.");
    await expect(confirmation(page)).toHaveCount(0);
  });

  test("a player can try again with the same key while the platform does not answer", async ({
    page,
  }) => {
    await registerPlayer(page);
    const keys = await sellDay(page);
    const lost = new Set<string | null>();
    let isBroken = true;
    await page.route(BUY_BACK, async (route) => {
      if (!isBroken) return route.fallback();
      lost.add(await route.request().headerValue("idempotency-key"));
      return route.abort();
    });
    await goToRewards(page);
    await page.getByRole("button", { name: OPEN }).click();
    await confirmation(page).click();
    await expect(dialog(page)).toContainText("You never pay twice for a day.");
    isBroken = false;
    await confirmation(page).click();
    await expect(dialog(page)).toBeHidden();
    expect([...lost]).toEqual(keys);
  });
});

// [test:daily-rewards/fr-009-keyboard#1]
test("A player buys back a day with the keyboard only", async ({ page }) => {
  await registerPlayer(page);
  const keys = await sellDay(page);
  await goToRewards(page);
  await expect(dayCard(page, "January 7")).toBeVisible();
  const focused = page.locator(":focus");
  const tabTo = async (name: string): Promise<void> => {
    await expect(async () => {
      await page.keyboard.press("Tab");
      await expect(focused).toHaveAccessibleName(name, { timeout: 100 });
    }).toPass({ intervals: [0] });
  };
  await tabTo(OPEN);
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: OPEN })).toBeFocused();
  expect(keys).toEqual([]);

  await page.keyboard.press("Enter");
  await expect(dialog(page)).toBeVisible();
  await tabTo(CONFIRM);
  await page.keyboard.press("Enter");
  await expect(notice(page, "You received 68 stitches")).toBeVisible();
  await expect(focused).toHaveText("Bought back");
  expect(keys).toHaveLength(1);
});

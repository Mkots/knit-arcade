import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { giveStitches, test } from "@knit-arcade/browser/items";
import { expect, registerPlayer } from "@knit-arcade/browser/player";
import { open, readOverflow } from "@knit-arcade/browser/shell";
import type { Page } from "@playwright/test";

const PURCHASE = "**/api/v1/shop/*/purchase";

const card = (page: Page, name: string) =>
  page
    .getByRole("region", { name: "For sale" })
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
const buyButton = (page: Page, name: string) =>
  page.getByRole("button", { name: `Buy ${name}`, exact: true });
const dialog = (page: Page, name = "Pocket Otter") =>
  page.getByRole("dialog", { name: `Buy ${name}?` });
const confirmation = (page: Page) => dialog(page).getByRole("button", { name: /^Buy for/ });
const result = (page: Page) => dialog(page).getByRole("status");
const lookLink = (page: Page, name = "Pocket Otter") =>
  page.getByRole("link", { name: `Choose your look with ${name}` });
const announcement = (page: Page) => page.getByRole("status").filter({ hasText: "is yours now" });

/** Lets the platform refuse purchases with this code, whatever the request is. */
async function refuse(page: Page, status: number, code: string, details?: object): Promise<void> {
  await page.route(PURCHASE, (route) =>
    route.fulfill({
      status,
      json: { error: { code, message: "Refused", requestId: "test", ...(details && { details }) } },
    }),
  );
}

// [test:shop/fr-015#1]
test.describe("The confirmation", () => {
  test("shows the price and both balances, and then the item is owned", async ({
    page,
    offerItems,
  }) => {
    await offerItems({ "Pocket Otter": {}, "Silk Moth": {} });
    await giveStitches(await registerPlayer(page), 1700);
    await open(page, "/shop");
    let count = 0;
    const release = Promise.withResolvers<void>();
    await page.route(PURCHASE, async (route) => {
      count += 1;
      await release.promise;
      await route.continue();
    });
    await buyButton(page, "Pocket Otter").click();
    await expect(dialog(page).getByRole("definition")).toHaveText([
      "1,500 stitches",
      "1,700 stitches",
      "200 stitches",
    ]);
    expect(count).toBe(0);

    await confirmation(page).click();
    await expect(result(page)).toHaveText("The purchase is running…");
    await expect(confirmation(page)).toHaveAttribute("aria-disabled", "true");
    // Playwright would wait until the button can be used.
    await confirmation(page).dispatchEvent("click");
    release.resolve();
    await expect(dialog(page)).toBeHidden();
    expect(count).toBe(1);
    await expect(announcement(page)).toContainText("Pocket Otter is yours now.");
    await expect(card(page, "Pocket Otter")).toContainText("You own this");
    await expect(page.getByRole("main")).toContainText("You have 200 stitches.");
    await expect(page.getByRole("banner")).toContainText("200 stitches");
    // What is left does not cover the other one.
    await expect(card(page, "Silk Moth")).toContainText("You need 1,300 stitches more.");
    await lookLink(page).click();
    await expect(page).toHaveURL("/profile");
  });

  test("does nothing when it is closed", async ({ page, offerItems }) => {
    await offerItems({ "Pocket Otter": {} });
    await giveStitches(await registerPlayer(page), 1500);
    await open(page, "/shop");
    await buyButton(page, "Pocket Otter").click();
    await dialog(page).getByRole("button", { name: "Close" }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(buyButton(page, "Pocket Otter")).toBeFocused();
    await page.reload();
    await expect(page.getByRole("main")).toContainText("You have 1,500 stitches.");
  });

  test("repeats a purchase whose answer was lost, and pays once", async ({ page, offerItems }) => {
    await offerItems({ "Pocket Otter": {} });
    await giveStitches(await registerPlayer(page), 3000);
    await open(page, "/shop");
    const keys: (string | null)[] = [];
    await page.route(PURCHASE, async (route) => {
      keys.push(await route.request().headerValue("idempotency-key"));
      if (keys.length > 1) return route.continue();
      // The platform sells the item, but the browser never learns it.
      await route.fetch();
      return route.abort();
    });
    await buyButton(page, "Pocket Otter").click();
    await confirmation(page).click();
    await expect(announcement(page)).toBeVisible();
    await expect(page.getByRole("main")).toContainText("You have 1,500 stitches.");
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });
});

// [test:shop/fr-015-refused#1]
test.describe("A refused purchase", () => {
  test("says that the item is gone, and the page no longer shows it", async ({
    page,
    offerItems,
  }) => {
    const items = await offerItems({ "Pocket Otter": {} });
    await giveStitches(await registerPlayer(page), 1500);
    await open(page, "/shop");
    await buyButton(page, "Pocket Otter").click();
    await items.withdraw("Pocket Otter");
    await confirmation(page).click();
    await expect(result(page)).toHaveText(
      "This item is not for sale any more. Have a look at the others.",
    );
    await expect(confirmation(page)).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Escape");
    await expect(card(page, "Pocket Otter")).toHaveCount(0);
    await expect(page.getByRole("banner")).toContainText("1,500 stitches");
  });

  test("shows a new price, which has to be confirmed again", async ({ page, offerItems }) => {
    await offerItems({ "Pocket Otter": {} });
    await giveStitches(await registerPlayer(page), 6000);
    await open(page, "/shop");
    await refuse(page, 409, "price_changed", { price: 5000 });
    await buyButton(page, "Pocket Otter").click();
    await confirmation(page).click();
    await expect(result(page)).toContainText("It is 5,000 stitches now.");
    await expect(confirmation(page)).toHaveAccessibleName("Buy for 5,000 stitches");
    await expect(dialog(page).getByRole("definition")).toHaveText([
      "5,000 stitches",
      "6,000 stitches",
      "1,000 stitches",
    ]);
    const request = page.waitForRequest(PURCHASE);
    await confirmation(page).click();
    expect((await request).postDataJSON()).toEqual({ price: 5000 });
  });

  for (const { status, code, details, text } of [
    {
      status: 409,
      code: "insufficient_balance",
      details: { missing: 1 },
      text: "You need 1 stitch more. Games, tournaments and active days bring you stitches.",
    },
    { status: 409, code: "already_owned", text: "You own this item already." },
    { status: 503, code: "part_closed", text: "Please come back later." },
    { status: 403, code: "account_blocked", text: "This account is blocked" },
    { status: 409, code: "idempotency_conflict", text: "Close this window and start again." },
    { status: 400, code: "never_heard_of_it", text: "Something got tangled here." },
  ]) {
    test(`says what the player can do after ${code}`, async ({ page, offerItems }) => {
      await offerItems({ "Pocket Otter": {} });
      await giveStitches(await registerPlayer(page), 1500);
      await open(page, "/shop");
      await refuse(page, status, code, details);
      await buyButton(page, "Pocket Otter").click();
      await confirmation(page).click();
      await expect(result(page)).toContainText(text);
      await expect(card(page, "Pocket Otter")).not.toContainText("You own this");
    });
  }

  test("offers another try with the same key while the platform does not answer", async ({
    page,
    offerItems,
  }) => {
    await offerItems({ "Pocket Otter": {} });
    await giveStitches(await registerPlayer(page), 1500);
    await open(page, "/shop");
    const keys = new Set<string | null>();
    let isBroken = true;
    await page.route(PURCHASE, async (route) => {
      keys.add(await route.request().headerValue("idempotency-key"));
      return isBroken ? route.abort() : route.continue();
    });
    await buyButton(page, "Pocket Otter").click();
    await confirmation(page).click();
    await expect(result(page)).toContainText("You never pay twice for it.");
    isBroken = false;
    await confirmation(page).click();
    await expect(announcement(page)).toBeVisible();
    expect(keys.size).toBe(1);
  });
});

// [test:shop/fr-016#1]
test("A purchase works with the keyboard alone, and its result is announced", async ({
  page,
  offerItems,
}) => {
  await offerItems({ "Pocket Otter": {} });
  await giveStitches(await registerPlayer(page), 1500);
  await open(page, "/shop");
  const focused = page.locator(":focus");
  const tabTo = async (name: string): Promise<void> => {
    await expect(async () => {
      await page.keyboard.press("Tab");
      await expect(focused).toHaveAccessibleName(name, { timeout: 100 });
    }).toPass({ intervals: [0] });
  };
  await tabTo("Buy Pocket Otter");
  await page.keyboard.press("Enter");
  // The dialog takes the focus, and gives it back.
  expect(await focused.evaluate((element) => element.closest("dialog") !== null)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(buyButton(page, "Pocket Otter")).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(dialog(page)).toBeVisible();
  await tabTo("Buy for 1,500 stitches");
  await page.keyboard.press("Enter");
  await expect(announcement(page)).toContainText("Pocket Otter is yours now.");
  await expect(lookLink(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/profile");
});

// [test:shop/fr-016-mobile#1]
test("A purchase works at 320 pixels, without a barrier that an automated check finds", async ({
  page,
  offerItems,
}) => {
  await offerItems({
    "Pocket Otter": { saleEndsAt: new Date(Date.now() + 1e9).toISOString() },
    "Moth of the longest night": { rarity: "epic" },
    "Silk Hem": { type: "frame", rarity: "common" },
  });
  await giveStitches(await registerPlayer(page), 3000);
  // Higher than the page, because a control below the bar at the bottom counts as too small.
  await page.setViewportSize({ width: 320, height: 4000 });

  const check = async (): Promise<void> => {
    expect(await readOverflow(page)).toBe(0);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      expect(await findAccessibilityViolations(page)).toEqual([]);
    }
    const small = await page
      .locator("main a:visible, main button:visible, dialog button:visible")
      .evaluateAll((controls) =>
        controls
          .filter((control) => {
            const { width, height } = control.getBoundingClientRect();
            return width < 44 || height < 44;
          })
          .map((control) => control.outerHTML),
      );
    expect(small).toEqual([]);
  };
  await open(page, "/shop");
  await expect(buyButton(page, "Pocket Otter")).toBeVisible();
  await check();
  await buyButton(page, "Pocket Otter").click();
  await expect(dialog(page)).toBeInViewport({ ratio: 1 });
  await check();
  await confirmation(page).click();
  await expect(card(page, "Pocket Otter")).toContainText("You own this");
  await page.getByRole("link", { name: "Your collection" }).click();
  await expect(page.getByRole("heading", { name: "Pocket Otter" })).toBeVisible();
  await check();
});

import type { Page } from "@playwright/test";

import { findAccessibilityViolations } from "./accessibility.ts";
import { calm, disturb } from "./api-proxy.ts";
import { changeWallet, describeStitches, leaveBeads } from "./ledger.ts";
import { expect, PASSWORD, registerPlayer, test } from "./player.ts";
import { comeBack, open, readOverflow } from "./shell.ts";

const balance = (page: Page) => page.getByRole("region", { name: "Your balance" });
const history = (page: Page) => page.getByRole("region", { name: "History" });
/** The list below the filter. */
const entries = (page: Page) => history(page).getByRole("list").last().getByRole("listitem");
const amount = (page: Page, name: "Beads" | "Stitches") =>
  balance(page)
    .locator("dl > div")
    .filter({ has: page.getByText(name, { exact: true }) })
    .getByRole("definition");
const refill = (page: Page) => page.getByRole("button", { name: "Fill up to 100 beads" });

// [test:wallet/fr-012#1]
test.describe("The wallet", () => {
  test("shows a player both balances, the state of the refill and that nothing has a money value", async ({
    page,
  }) => {
    const email = await registerPlayer(page);
    await changeWallet(email, (wallet, tx, id) => wallet.post(tx, describeStitches(id, 1250)));
    await open(page, "/wallet");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Wallet");
    await expect(amount(page, "Beads")).toHaveText("1,000");
    await expect(amount(page, "Stitches")).toHaveText("1,250");
    await expect(page.getByText("no money value")).toHaveText(
      "Beads and stitches have no money value. They cannot be bought, paid out or given away.",
    );
    await expect(refill(page)).toHaveAttribute("aria-disabled", "true");
    await expect(refill(page)).toHaveAccessibleDescription(
      /as soon as you have fewer than 10 beads/,
    );

    // The server knows them already, so they are there without scripts.
    const answer = await page.request.get("/wallet");
    expect(answer.headers()["cache-control"]).toBe("private, no-store");
    expect(await answer.text()).toContain(">1,250<");
  });

  test("offers the refill below 10 beads, and says when the next one is possible", async ({
    page,
  }) => {
    const email = await registerPlayer(page);
    await leaveBeads(email, 9);
    await open(page, "/wallet");
    await expect(amount(page, "Beads")).toHaveText("9");
    await expect(refill(page)).toHaveAccessibleDescription(/You have fewer than 10 beads/);
    await refill(page).click();
    await expect(amount(page, "Beads")).toHaveText("100");
    await expect(refill(page)).toHaveAttribute("aria-disabled", "true");
    await expect(refill(page)).toHaveAccessibleDescription(/possible from .*12:00\sAM UTC/);
    await expect(entries(page).first()).toContainText("Free refill");
  });

  test("asks a guest to sign in, shows no balance, and is there afterwards", async ({
    page,
    context,
  }) => {
    const email = await registerPlayer(page);
    // The page of the account would notice the lost session, and load itself again instead of the wallet.
    await page.goto("about:blank");
    await context.clearCookies();
    await page.goto("/wallet");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
    await expect(page.getByText(/\d (beads|stitches)/)).toHaveCount(0);
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.locator("form").getByRole("button").click();
    await expect(page).toHaveURL("/wallet");
    await expect(amount(page, "Beads")).toHaveText("1,000");
  });
});

// [test:wallet/fr-012-unavailable#1]
test.describe("A wallet that cannot be read", () => {
  test.afterEach(calm);

  test("says so, offers another try and never shows a number", async ({ page }) => {
    await registerPlayer(page);
    await disturb("/v1/wallet", "fail");
    await open(page, "/wallet");
    const again = balance(page).getByRole("button", { name: "Try again" });
    await expect(again).toBeVisible();
    await expect(balance(page)).toContainText("The arcade cannot reach this part at the moment.");
    await expect(balance(page)).not.toContainText(/\d/);
    // The other section works on.
    await expect(history(page).getByText("Starting balance")).toBeVisible();

    await calm();
    await again.click();
    await expect(amount(page, "Beads")).toHaveText("1,000");

    // An amount that was right a moment ago is not shown either.
    await disturb("/v1/wallet", "fail");
    await comeBack(page);
    await expect(again).toBeVisible();
    await expect(balance(page)).not.toContainText(/\d/);
  });
});

test("A refill whose request was lost is repeated with the same key", async ({ page }) => {
  const email = await registerPlayer(page);
  await leaveBeads(email, 0);
  await open(page, "/wallet");
  const keys: (string | null)[] = [];
  await page.route("**/api/v1/wallet/refill", async (route) => {
    keys.push(await route.request().headerValue("idempotency-key"));
    return keys.length === 1 ? route.abort() : route.continue();
  });
  await refill(page).click();
  await expect(balance(page).getByRole("status")).toContainText("The refill did not work:");
  await expect(amount(page, "Beads")).toHaveText("0");
  await refill(page).click();
  await expect(amount(page, "Beads")).toHaveText("100");
  expect(keys).toHaveLength(2);
  expect(keys[1]).toBe(keys[0]);
});

// [test:wallet/fr-020#1]
test.describe("Everybody can use the wallet", () => {
  test("without a mouse, and hears the result of a refill", async ({ page }) => {
    const email = await registerPlayer(page);
    await leaveBeads(email, 9);
    for (let count = 0; count < 25; count += 1) {
      await changeWallet(email, (wallet, tx, id) => wallet.post(tx, describeStitches(id, 1)));
    }
    await open(page, "/wallet");
    const focused = page.locator(":focus");
    const tabTo = async (name: string, key = "Tab"): Promise<void> => {
      await expect(async () => {
        await page.keyboard.press(key);
        await expect(focused).toHaveAccessibleName(name, { timeout: 100 });
      }).toPass();
      expect(
        await focused.evaluate((element) =>
          Number.parseFloat(getComputedStyle(element).outlineWidth),
        ),
      ).toBeGreaterThanOrEqual(2);
    };
    const announcement = page.getByRole("main").getByRole("status");
    await expect(announcement).toBeEmpty();
    await tabTo("Fill up to 100 beads");
    await page.keyboard.press("Enter");
    await expect(announcement).toHaveText("You got 91 beads. Now you have 100 beads.");
    // The focus stays, and a second activation does nothing.
    await expect(refill(page)).toBeFocused();
    await expect(refill(page)).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Enter");

    await expect(entries(page)).toHaveCount(20);
    await tabTo("Show more");
    await page.keyboard.press("Enter");
    await expect(entries(page)).toHaveCount(28);
    await expect(entries(page).nth(20)).toBeFocused();
    await tabTo("Beads", "Shift+Tab");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/wallet?currency=beads");
    await expect(entries(page)).toHaveCount(3);
  });

  test("at a width of 320 pixels, and without a barrier that an automated check finds", async ({
    page,
  }) => {
    const email = await registerPlayer(page);
    await changeWallet(email, async (wallet, tx, id) => {
      await wallet.post(tx, describeStitches(id, 123_456_789));
    });
    await leaveBeads(email, 9);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      // Higher than the page, because a control below the bar at the bottom counts as too small.
      await page.setViewportSize({ width: 320, height: 3000 });
      await open(page, "/wallet");
      await expect(history(page).getByText("Starting balance")).toBeVisible();
      expect(await readOverflow(page)).toBe(0);
      const cutOff = await page.evaluate(() =>
        [...document.querySelectorAll("main *, header *")]
          .filter((element) => element.checkVisibility())
          .filter((element) => {
            const { left, right } = element.getBoundingClientRect();
            return left < -0.5 || right > document.documentElement.clientWidth + 0.5;
          })
          .map((element) => element.outerHTML.slice(0, 200)),
      );
      expect(cutOff).toEqual([]);
      expect(await findAccessibilityViolations(page)).toEqual([]);
    }
  });
});

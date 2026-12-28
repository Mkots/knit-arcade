import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { calm, disturb } from "@knit-arcade/browser/api-proxy";
import { giveStitches, test } from "@knit-arcade/browser/items";
import { changeWallet, switchExchange } from "@knit-arcade/browser/ledger";
import { expect, registerPlayer } from "@knit-arcade/browser/player";
import { open, readOverflow } from "@knit-arcade/browser/shell";
import type { Page, Route } from "@playwright/test";

const EXCHANGE = "**/api/v1/exchange";
const QUOTE = "**/api/v1/exchange/quote?*";

const section = (page: Page) => page.getByRole("region", { name: "Exchange stitches for beads" });
const history = (page: Page) => page.getByRole("region", { name: "History" });
const amount = (page: Page) => section(page).getByLabel("Stitches to exchange");
const preview = (page: Page) => section(page).locator("form").getByRole("status");
const outcome = (page: Page) => section(page).getByRole("status").first();
const askButton = (page: Page) => section(page).getByRole("button", { name: "Exchange…" });
const dialog = (page: Page) => page.getByRole("dialog", { name: /^Exchange .*\?$/ });
const confirmation = (page: Page) => dialog(page).getByRole("button", { name: "Exchange now" });
const repetition = (page: Page) =>
  dialog(page).getByRole("button", { name: "Repeat the exchange" });
const wayBack = (page: Page) =>
  section(page).getByRole("button", { name: "Go on with the exchange of 300 stitches" });
const fact = (page: Page, name: string) =>
  section(page)
    .locator("dl > div")
    .filter({ has: page.getByText(name, { exact: true }) })
    .getByRole("definition");

/** A player with these stitches and 1000 beads, who looks at the exchange. */
async function openExchange(page: Page, stitches: number): Promise<string> {
  const email = await registerPlayer(page);
  if (stitches > 0) await giveStitches(email, stitches);
  await open(page, "/wallet");
  await expect(fact(page, "You have")).toBeVisible();
  return email;
}

/** Chooses an amount, waits for its preview and opens the confirmation. */
async function ask(page: Page, stitches: number): Promise<void> {
  await amount(page).fill(String(stitches));
  await expect(askButton(page)).not.toHaveAttribute("aria-disabled");
  await askButton(page).click();
  await expect(dialog(page)).toBeVisible();
}

const isExchange = (route: Route): boolean => route.request().method() === "POST";

// [test:currency-exchange/fr-008#1]
test("The section shows the rate, the balances, the limit and the largest amount", async ({
  page,
}) => {
  await openExchange(page, 12_345);
  await expect(fact(page, "Rate")).toHaveText("5 beads for 100 stitches");
  await expect(fact(page, "You have")).toHaveText("12,345 stitches and 1,000 beads");
  await expect(fact(page, "Left today")).toHaveText("5,000 stitches of 5,000 stitches");
  await expect(fact(page, "The limit starts again")).toHaveText(/12:00\sAM UTC\)$/);
  await expect(fact(page, "Most you can exchange now")).toHaveText("5,000 stitches");

  await ask(page, 4900);
  await confirmation(page).click();
  await expect(outcome(page)).toHaveText("You exchanged 4,900 stitches and got 245 beads.");
  await expect(fact(page, "Left today")).toHaveText("100 stitches of 5,000 stitches");
  await expect(fact(page, "Most you can exchange now")).toHaveText("100 stitches");
  // More than the rest is not reduced to it.
  await amount(page).fill("200");
  await expect(preview(page)).toHaveText("You can only exchange 100 stitches more today.");
  await expect(askButton(page)).toHaveAttribute("aria-disabled", "true");

  await ask(page, 100);
  await confirmation(page).click();
  await expect(section(page)).toContainText("everything that is possible on one day");
  await expect(fact(page, "The limit starts again")).toBeVisible();
  await expect(section(page).getByRole("button")).toHaveCount(0);
});

// [test:currency-exchange/fr-008-too-few#1]
test("A player with 99 stitches learns how many are needed, and has no button", async ({
  page,
}) => {
  await openExchange(page, 99);
  await expect(section(page)).toContainText("You need at least 100 stitches for an exchange.");
  await expect(fact(page, "Most you can exchange now")).toHaveText("0 stitches");
  await expect(section(page).getByRole("button")).toHaveCount(0);
  await expect(section(page).getByRole("table")).toBeVisible();
});

// [test:currency-exchange/fr-008-unavailable#1]
test.describe("Balances that cannot be read", () => {
  test.afterEach(calm);

  test("leave no number and no way to exchange anything", async ({ page }) => {
    await giveStitches(await registerPlayer(page), 1000);
    await disturb("/v1/exchange", "fail");
    await open(page, "/wallet");
    await expect(section(page)).toContainText("The arcade cannot reach this part at the moment.");
    await expect(section(page).getByRole("button")).toHaveText(["Try again"]);
    await expect(section(page)).not.toContainText(/\d/);
    await calm();
    await section(page).getByRole("button", { name: "Try again" }).click();
    await expect(askButton(page)).toBeVisible();
  });
});

// [test:currency-exchange/fr-009#1]
test("The preview shows both balances afterwards, says that it is final, and changes nothing", async ({
  page,
}) => {
  await openExchange(page, 2000);
  let count = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/exchange")) count += 1;
  });
  await expect(preview(page)).toContainText("For 100 stitches you get 5 beads.");
  await amount(page).fill("500");
  await expect(preview(page)).toHaveText(
    "For 500 stitches you get 25 beads. Afterwards you have 1,500 stitches and 1,025 beads. An exchange cannot be undone.",
  );
  await amount(page).fill("150");
  await expect(preview(page)).toHaveText(
    "Please choose a multiple of 100 stitches, and at least 100 stitches.",
  );
  await expect(askButton(page)).toHaveAttribute("aria-disabled", "true");

  await ask(page, 500);
  await expect(dialog(page).getByRole("definition")).toHaveText([
    "500 stitches",
    "25 beads",
    "1,500 stitches and 1,025 beads",
  ]);
  await expect(dialog(page)).toContainText("An exchange cannot be undone.");
  await dialog(page).getByRole("button", { name: "Close" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(askButton(page)).toBeFocused();
  await page.reload();
  await expect(fact(page, "You have")).toHaveText("2,000 stitches and 1,000 beads");
  await expect(fact(page, "Left today")).toHaveText("5,000 stitches of 5,000 stitches");
  expect(count).toBe(0);
});

// [test:currency-exchange/fr-011#1]
test("Each rarity has the price of the shop and the beads for the same stitches", async ({
  page,
  offerItems,
}) => {
  const items = { "Pocket Otter": "common", "Silk Moth": "rare", "Moon Loom": "epic" };
  await offerItems(
    Object.fromEntries(Object.entries(items).map(([name, rarity]) => [name, { rarity }])),
  );
  await openExchange(page, 0);
  const rows = section(page).getByRole("table").getByRole("row");
  await expect(rows).toHaveCount(4);
  const prices: string[] = [];
  for (const [index, texts] of [
    ["Common", "1,500 stitches", "75 beads"],
    ["Rare", "5,000 stitches", "250 beads"],
    ["Epic", "15,000 stitches", "750 beads"],
  ].entries()) {
    const row = rows.nth(index + 1);
    for (const text of texts) await expect(row).toContainText(text);
    prices.push(await row.getByRole("cell").first().innerText());
  }
  await section(page).getByRole("link", { name: "Go to the shop" }).click();
  await expect(page).toHaveURL("/shop");
  for (const [index, name] of Object.keys(items).entries()) {
    const card = page
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name, exact: true }) });
    await expect(card).toContainText(prices[index] ?? "no price");
  }
});

// [test:currency-exchange/fr-007-preview#1]
test("A rate that changed meanwhile leads to a new preview, and nothing is exchanged", async ({
  page,
}) => {
  await openExchange(page, 1000);
  // The page was opened under a release that gave 6 beads.
  let isOld = true;
  await page.route(QUOTE, async (route) => {
    if (!isOld) return route.continue();
    const response = await route.fetch();
    return route.fulfill({ response, json: { ...(await response.json()), beads: 18 } });
  });
  await ask(page, 300);
  await expect(dialog(page)).toContainText("18 beads");
  isOld = false;
  await confirmation(page).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(outcome(page)).toHaveText(
    "Nothing was exchanged. The rate is another one now. Please look at the new preview.",
  );
  await expect(preview(page)).toContainText("For 300 stitches you get 15 beads.");
  await expect(fact(page, "You have")).toHaveText("1,000 stitches and 1,000 beads");
  await ask(page, 300);
  await confirmation(page).click();
  await expect(outcome(page)).toHaveText("You exchanged 300 stitches and got 15 beads.");
});

test("Stitches that were spent meanwhile are not exchanged, and the page shows what is left", async ({
  page,
}) => {
  const email = await openExchange(page, 1000);
  await ask(page, 300);
  await changeWallet(email, (wallet, tx, accountId) =>
    wallet.post(tx, {
      key: `shop:${accountId}`,
      kind: "shop_purchase",
      reference: { type: "item", id: accountId },
      postings: [
        { side: "player", accountId, currency: "stitches", amount: -900 },
        { side: "sink", currency: "stitches", amount: 900 },
      ],
    }),
  );
  await confirmation(page).click();
  await expect(outcome(page)).toHaveText(
    "Nothing was exchanged. You do not have enough stitches for this.",
  );
  await expect(fact(page, "You have")).toHaveText("100 stitches and 1,000 beads");
});

// [test:currency-exchange/fr-014-page#1]
test.describe("While the exchange is switched off", () => {
  test.afterEach(() => switchExchange("open"));

  test("the section says so, and has no button", async ({ page }) => {
    await openExchange(page, 1000);
    await ask(page, 300);
    await switchExchange("closed");
    await confirmation(page).click();
    await expect(outcome(page)).toHaveText(
      "Nothing was exchanged. The exchange is closed for a while. Please come back later.",
    );
    await expect(askButton(page)).toHaveCount(0);

    await page.reload();
    await expect(section(page)).toContainText("The exchange is closed for a while.");
    await expect(fact(page, "Rate")).toBeVisible();
    await expect(fact(page, "You have")).toHaveText("1,000 stitches and 1,000 beads");
    await expect(section(page).getByRole("button")).toHaveCount(0);
  });
});

// [test:currency-exchange/fr-015#1]
test.describe("While the result is unknown", () => {
  test.afterEach(calm);

  for (const { name, answer } of [
    { name: "a lost connection", answer: (route: Route) => route.abort() },
    ...[
      { status: 500, code: "internal_error" },
      { status: 503, code: "unavailable" },
      { status: 429, code: "rate_limited" },
      { status: 403, code: "account_blocked" },
    ].map(({ status, code }) => ({
      name: code,
      answer: (route: Route) =>
        route.fulfill({
          status,
          json: { error: { code, message: "Refused", requestId: "test" } },
        }),
    })),
  ]) {
    test(`after ${name}, the page says so and offers only the same exchange`, async ({ page }) => {
      await openExchange(page, 1000);
      const requests: unknown[] = [];
      await page.route(EXCHANGE, async (route) => {
        if (!isExchange(route)) return route.continue();
        const key = await route.request().headerValue("idempotency-key");
        requests.push({ key, body: route.request().postDataJSON() });
        return requests.length === 1 ? answer(route) : route.continue();
      });
      await ask(page, 300);
      await confirmation(page).click();
      await expect(dialog(page).getByRole("status")).toContainText(
        "We do not know yet whether the exchange was carried out.",
      );
      await expect(confirmation(page)).toHaveCount(0);
      await repetition(page).click();
      await expect(outcome(page)).toHaveText("You exchanged 300 stitches and got 15 beads.");
      await expect(fact(page, "You have")).toHaveText("700 stitches and 1,015 beads");
      expect(requests).toHaveLength(2);
      expect(requests[1]).toEqual(requests[0]);
    });
  }

  test("balances and history are read before the next exchange", async ({ page }) => {
    await openExchange(page, 1000);
    const release = Promise.withResolvers<void>();
    await ask(page, 300);
    await page.route("**/api/v1/wallet/transactions?*", async (route) => {
      await release.promise;
      return route.continue();
    });
    await confirmation(page).click();
    await expect(outcome(page)).toHaveText("You exchanged 300 stitches and got 15 beads.");
    await expect(fact(page, "You have")).toHaveText("700 stitches and 1,015 beads");
    await expect(preview(page)).toContainText("400 stitches and 1,030 beads");
    // Only the history is missing.
    await expect(askButton(page)).toHaveAttribute("aria-disabled", "true");
    release.resolve();
    await expect(askButton(page)).not.toHaveAttribute("aria-disabled");
    await expect(history(page)).toContainText("Stitches exchanged for beads");
  });

  test("a history that cannot be read keeps the next exchange waiting", async ({ page }) => {
    await openExchange(page, 1000);
    await ask(page, 300);
    await disturb("/v1/wallet/transactions", "fail");
    await confirmation(page).click();
    await expect(outcome(page)).toContainText("Another exchange has to wait.");
    await expect(askButton(page)).toHaveAttribute("aria-disabled", "true");
    await calm();
    await section(page).getByRole("button", { name: "Read them again" }).click();
    await expect(askButton(page)).not.toHaveAttribute("aria-disabled");
    await expect(outcome(page)).toHaveText("You exchanged 300 stitches and got 15 beads.");
  });
});

// [test:currency-exchange/fr-015-closed#1]
test("An exchange whose answer was lost can only be repeated, also after the dialog was closed", async ({
  page,
}) => {
  await openExchange(page, 1000);
  const keys: (string | null)[] = [];
  await page.route(EXCHANGE, async (route) => {
    if (!isExchange(route)) return route.continue();
    keys.push(await route.request().headerValue("idempotency-key"));
    if (keys.length > 1) return route.continue();
    // The platform carries it out, but the browser never learns it.
    await route.fetch();
    return route.abort();
  });
  await ask(page, 300);
  await confirmation(page).click();
  await expect(repetition(page)).toBeVisible();
  await dialog(page).getByRole("button", { name: "Close" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(outcome(page)).toContainText("We do not know yet");
  await expect(askButton(page)).toHaveCount(0);
  await expect(amount(page)).toHaveCount(0);
  await expect(section(page).getByRole("button")).toHaveCount(1);

  // A look at another page changes nothing about it.
  await section(page).getByRole("link", { name: "Go to the shop" }).click();
  await expect(page).toHaveURL("/shop");
  await page.goBack();
  await wayBack(page).click();
  await expect(dialog(page)).toContainText("We do not know yet");
  await repetition(page).click();
  await expect(outcome(page)).toHaveText("You exchanged 300 stitches and got 15 beads.");
  await expect(fact(page, "You have")).toHaveText("700 stitches and 1,015 beads");
  await expect(history(page).getByText("Stitches exchanged for beads")).toHaveCount(1);
  expect(keys).toHaveLength(2);
  expect(keys[1]).toBe(keys[0]);
});

// [test:currency-exchange/fr-013#1]
test.describe("Everybody can use the exchange", () => {
  test("without a mouse, and hears the preview, the result and a refusal", async ({ page }) => {
    await openExchange(page, 1000);
    await expect(preview(page)).toContainText("For 100 stitches");
    const focused = page.locator(":focus");
    const tabTo = async (name: string): Promise<void> => {
      await expect(async () => {
        await page.keyboard.press("Tab");
        await expect(focused).toHaveAccessibleName(name, { timeout: 100 });
      }).toPass({ intervals: [0] });
    };
    await tabTo("Stitches to exchange");
    await page.keyboard.press("ArrowUp");
    await expect(amount(page)).toHaveValue("200");
    await tabTo("More stitches");
    await page.keyboard.press("Enter");
    await expect(amount(page)).toHaveValue("300");
    // The regions exist before they say something, so that it is announced.
    await expect(outcome(page)).toBeEmpty();
    await expect(preview(page)).toContainText("For 300 stitches you get 15 beads.");
    await tabTo("Exchange…");
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toBeVisible();
    expect(await focused.evaluate((element) => element.closest("dialog") !== null)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(askButton(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await tabTo("Exchange now");
    await page.keyboard.press("Enter");
    await expect(outcome(page)).toHaveText("You exchanged 300 stitches and got 15 beads.");
    await expect(askButton(page)).toBeFocused();

    await amount(page).focus();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("800");
    await expect(preview(page)).toHaveText("You do not have enough stitches for this.");
  });

  test("at a width of 320 pixels, and without a barrier that an automated check finds", async ({
    page,
  }) => {
    await openExchange(page, 123_456_789);
    // Higher than the page, because a control below the bar at the bottom counts as too small.
    await page.setViewportSize({ width: 320, height: 4000 });
    const check = async (): Promise<void> => {
      expect(await readOverflow(page)).toBe(0);
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        expect(await findAccessibilityViolations(page)).toEqual([]);
      }
      const small = await page
        .locator("main a:visible, main button:visible, main input:visible, dialog button:visible")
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
    await section(page).getByRole("button", { name: "Largest amount" }).click();
    await expect(preview(page)).toContainText("For 5,000 stitches you get 250 beads.");
    await check();
    await askButton(page).click();
    await expect(dialog(page)).toBeInViewport({ ratio: 1 });
    await check();
    await confirmation(page).click();
    await expect(outcome(page)).toHaveText("You exchanged 5,000 stitches and got 250 beads.");
    await expect(askButton(page)).toHaveCount(0);
    await check();
  });
});

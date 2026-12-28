import { OWN_WEB } from "@knit-arcade/browser/addresses";
import { calm, disturb } from "@knit-arcade/browser/api-proxy";
import { giveStitches, test } from "@knit-arcade/browser/items";
import { createEmail, expect, registerPlayer, sendCredentials } from "@knit-arcade/browser/player";
import { open } from "@knit-arcade/browser/shell";
import type { Page } from "@playwright/test";

import { startOwnWeb } from "./own-web.ts";

const shop = (page: Page) => page.getByRole("region", { name: "For sale" });
const names = (page: Page) => shop(page).getByRole("heading", { level: 3 });
const card = (page: Page, name: string) =>
  shop(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });

const daysFromNow = (days: number): string =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

// [test:shop/fr-004#1]
test("A player filters the shop, and sees what they own, can afford and lack", async ({
  page,
  offerItems,
}) => {
  await offerItems({
    "Pocket Otter": { saleStartsAt: daysFromNow(-2), saleEndsAt: daysFromNow(7) },
    "Silk Moth": { rarity: "epic", saleStartsAt: daysFromNow(-3) },
    "Zigzag Hem": { type: "frame", rarity: "rare", saleStartsAt: daysFromNow(-1) },
    "Later Lamb": { saleStartsAt: daysFromNow(1) },
  });
  await giveStitches(await registerPlayer(page), 6000);
  await open(page, "/shop");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Shop");
  await expect(shop(page)).toContainText("You have 6,000 stitches.");
  await expect(names(page)).toHaveText(["Zigzag Hem", "Pocket Otter", "Silk Moth"]);

  const otter = card(page, "Pocket Otter");
  await expect(otter.getByRole("img", { name: "Something made of wool" })).toBeVisible();
  await expect(otter).toContainText("The description of Pocket Otter.");
  await expect(otter.getByRole("definition")).toHaveText([
    "Avatar",
    /^Common/,
    "1,500 stitches",
    /UTC\)$/,
  ]);
  await expect(otter.getByRole("button", { name: "Buy Pocket Otter" })).toBeVisible();
  await expect(card(page, "Zigzag Hem")).toContainText("Rare");
  await expect(card(page, "Silk Moth")).toContainText("Epic");
  await expect(card(page, "Silk Moth")).toContainText("You need 9,000 stitches more.");
  await expect(card(page, "Silk Moth").getByRole("button")).toHaveCount(0);

  const filter = page.getByRole("navigation", { name: "Which items are shown" });
  await filter.getByRole("link", { name: "Frames" }).click();
  await expect(page).toHaveURL("/shop?type=frame");
  await expect(names(page)).toHaveText(["Zigzag Hem"]);
  await expect(filter.getByRole("link", { name: "Frames" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await filter.getByRole("link", { name: "Backgrounds" }).click();
  await expect(shop(page)).toContainText("Nothing of this kind is for sale right now.");
  await filter.getByRole("link", { name: "Everything" }).click();
  await expect(names(page)).toHaveCount(3);

  // The server knows everything already, so it is there without scripts.
  const answer = await page.request.get("/shop?type=frame");
  expect(answer.headers()["cache-control"]).toBe("private, no-store");
  const html = await answer.text();
  expect(html).toContain('<h3 class="text-xl font-bold">Zigzag Hem</h3>');
  expect(html).not.toContain('<h3 class="text-xl font-bold">Silk Moth</h3>');
});

// [test:shop/fr-004-guest#1]
test("A guest sees prices, and comes back to the shop after the way through the account", async ({
  page,
  offerItems,
}) => {
  await offerItems({ "Pocket Otter": {} });
  await open(page, "/shop?type=avatar");
  const otter = card(page, "Pocket Otter");
  await expect(otter).toContainText("1,500 stitches");
  await expect(shop(page)).not.toContainText("You have");
  await expect(otter.getByRole("button")).toHaveCount(0);
  await otter.getByRole("link", { name: "Sign in to buy Pocket Otter" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
  await page.getByRole("main").getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Create an account");
  await sendCredentials(page, { email: createEmail() });
  await expect(page).toHaveURL("/shop?type=avatar");
  await expect(card(page, "Pocket Otter")).toContainText("You need 1,500 stitches more.");
});

test.describe("A shop of its own", () => {
  // [test:shop/fr-004-empty#1]
  test("says so while nothing is for sale", async ({ page }) => {
    await using web = await startOwnWeb(undefined);
    web.answer({
      "/v1/shop": { open: true, stitches: null, items: [] },
    });
    await open(page, `${OWN_WEB}/shop`);
    await expect(shop(page)).toContainText(
      "Nothing is for sale right now. Purl is knitting something new.",
    );
    await expect(names(page)).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Parts of the shop" })).toBeVisible();
  });

  test("says that it is closed, shows its items and sells none", async ({ page }) => {
    const picture = {
      url: `${OWN_WEB}/items/button-fox.webp`,
      width: 512,
      height: 512,
      alt: "Fox",
    };
    const item = { type: "avatar", rarity: "common", name: "Pocket Otter", description: "Soft." };
    await using web = await startOwnWeb(undefined);
    web.answer({
      "/v1/shop": {
        open: false,
        stitches: 2000,
        items: [
          {
            ...item,
            id: "0197f2a0-0000-7000-8000-00000000000a",
            picture,
            price: 1500,
            saleEndsAt: null,
            owned: false,
            missing: 0,
          },
        ],
      },
    });
    await open(page, `${OWN_WEB}/shop`);
    await expect(shop(page)).toContainText("The shop is closed for a while.");
    await expect(card(page, "Pocket Otter")).toContainText("1,500 stitches");
    await expect(shop(page).getByRole("button")).toHaveCount(0);
  });
});

test.describe("A platform with a problem", () => {
  test.afterEach(calm);

  // [test:shop/fr-004-loading#1]
  test("lets the page show a placeholder, and the items as soon as they are there", async ({
    page,
    offerItems,
  }) => {
    await offerItems({ "Pocket Otter": {} });
    await disturb("/v1/shop", "wait");
    const release = Promise.withResolvers<void>();
    // The browser gets its answer when the test wants it.
    await page.route("**/api/v1/shop?*", async (route) => {
      await release.promise;
      await route.continue();
    });
    await page.goto("/shop");
    await expect(shop(page).locator('[aria-busy="true"]')).toContainText("Loading…");
    await expect(names(page)).toHaveCount(0);
    // The rest of the page works meanwhile.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Shop");
    await calm();
    release.resolve();
    await expect(card(page, "Pocket Otter")).toBeVisible();
    await expect(shop(page).locator('[aria-busy="true"]')).toHaveCount(0);
  });

  test("lets the page say so, and offer another try", async ({ page, offerItems }) => {
    await offerItems({ "Pocket Otter": {} });
    await disturb("/v1/shop", "fail");
    await open(page, "/shop");
    await expect(shop(page)).toContainText("The arcade cannot reach this part at the moment.");
    await calm();
    await shop(page).getByRole("button", { name: "Try again" }).click();
    await expect(card(page, "Pocket Otter")).toBeVisible();
  });
});

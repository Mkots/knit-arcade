import { giveStitches, test } from "@knit-arcade/browser/items";
import {
  createEmail,
  expect,
  PASSWORD,
  registerPlayer,
  sendCredentials,
} from "@knit-arcade/browser/player";
import { open } from "@knit-arcade/browser/shell";
import type { Page } from "@playwright/test";

const group = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const card = (page: Page, name: string) =>
  page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name, exact: true, level: 4 }) });

async function buy(page: Page, name: string): Promise<void> {
  await open(page, "/shop");
  await page.getByRole("button", { name: `Buy ${name}` }).click();
  await page.getByRole("button", { name: /^Buy for/ }).click();
  await expect(page.getByText(`${name} is yours now.`)).toBeVisible();
}

// [test:shop/fr-011#1]
test.describe("The collection", () => {
  test("shows each item by type, with its day and where it came from", async ({
    page,
    offerItems,
  }) => {
    await offerItems({ "Silk Hem": { type: "frame", rarity: "rare" } });
    await giveStitches(await registerPlayer(page), 5000);
    await buy(page, "Silk Hem");
    await page.getByRole("link", { name: "Your collection" }).click();
    await expect(page).toHaveURL("/shop?view=collection");

    const headings = (name: string) => group(page, name).getByRole("heading", { level: 4 });
    await expect(headings("Avatars")).toHaveText(["Button Fox", "Woolly Owl", "Thimble Mouse"]);
    await expect(headings("Frames")).toHaveText(["Silk Hem", "Plain Hem"]);
    await expect(headings("Backgrounds")).toHaveText(["Linen Room"]);

    const bought = card(page, "Silk Hem");
    await expect(bought).toContainText("Rare");
    await expect(bought).toContainText(/Bought on \w+ \d+, \d{4}/);
    const starter = card(page, "Button Fox");
    await expect(starter).toContainText("Part of the starter set");
    const picture = starter.getByRole("img", { name: /^A felt fox/ });
    // The picture really exists.
    await expect
      .poll(() =>
        picture.evaluate((image) => image instanceof HTMLImageElement && image.naturalWidth),
      )
      .toBe(512);
    await starter.getByRole("link", { name: "Choose your look with Button Fox" }).click();
    await expect(page).toHaveURL("/profile");
  });

  test("belongs to its player, so a guest has to sign in first", async ({ page, context }) => {
    const email = await registerPlayer(page, createEmail());
    // The page of a player would notice the change and load itself again, which aborts the way to the shop.
    await page.goto("about:blank");
    await context.clearCookies();
    await page.goto("/shop?view=collection");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
    await sendCredentials(page, { email, password: PASSWORD });
    await expect(page).toHaveURL("/shop?view=collection");
    await expect(card(page, "Plain Hem")).toBeVisible();
  });
});

// [test:shop/fr-013#1]
test("An item that was withdrawn stays with its owner, and nobody can give it away", async ({
  page,
  offerItems,
}) => {
  const items = await offerItems({ "Pocket Otter": {} });
  await giveStitches(await registerPlayer(page), 1500);
  await buy(page, "Pocket Otter");
  await items.withdraw("Pocket Otter");
  await open(page, "/shop");
  await expect(page.getByRole("heading", { name: "Pocket Otter" })).toHaveCount(0);
  await open(page, "/shop?view=collection");
  await expect(card(page, "Pocket Otter")).toBeVisible();
  // Its only way leads to the profile.
  await expect(card(page, "Pocket Otter").getByRole("link")).toHaveCount(1);
  await expect(card(page, "Pocket Otter").getByRole("button")).toHaveCount(0);
});

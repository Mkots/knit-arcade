import {
  LARGE,
  menuButton,
  navigation,
  open,
  PAGES,
  PARTS,
  readOverflow,
  SMALL,
} from "@knit-arcade/browser/shell";
import { expect, type Page, test } from "@playwright/test";

const BAR = {
  Lobby: "/",
  Games: "/games",
  Tournaments: "/tournaments",
  Rewards: "/rewards",
  Profile: "/profile",
};
const MENU = { Rankings: "/rankings", Shop: "/shop", Wallet: "/wallet", Settings: "/settings" };
const ALL = { ...BAR, ...MENU };

const readNames = (page: Page): Promise<string[]> =>
  navigation(page).getByRole("link").allTextContents();

// [test:app-shell/fr-004#1]
test.describe("Five entries at the bottom and a menu lead to every part of the platform on a phone", () => {
  for (const width of [320, SMALL.width]) {
    test(`with a width of ${width} pixels`, async ({ page }) => {
      await page.setViewportSize({ ...SMALL, width });
      await open(page, "/");
      expect(await readNames(page)).toEqual(Object.keys(BAR));
      const box = await navigation(page).boundingBox();
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeCloseTo(SMALL.height, 0);
      expect(await readOverflow(page)).toBe(0);

      for (const [name, path] of Object.entries(BAR)) {
        const entry = navigation(page).getByRole("link", { name, exact: true });
        await entry.click();
        await expect(page).toHaveURL(path);
        await expect(entry).toHaveAttribute("aria-current", "page");
        await expect(entry.locator("svg")).toBeVisible();
        await expect(entry.getByText(name)).toBeVisible();
        await expect(navigation(page).locator("[aria-current]")).toHaveCount(1);
      }
      for (const [name, path] of Object.entries(MENU)) {
        await menuButton(page).click();
        const entry = page.getByRole("link", { name, exact: true });
        await entry.click();
        // The wallet asks a guest to sign in first.
        await expect(page).toHaveURL(path === "/wallet" ? "/sign-in?to=%2Fwallet" : path);
        await expect(entry).toBeHidden();
        await expect(navigation(page).locator("[aria-current]")).toHaveCount(0);
      }
    });
  }

  test("and the current one has a line and a filled symbol", async ({ page }) => {
    await page.setViewportSize(SMALL);
    await open(page, "/games");
    const look = (name: string) =>
      navigation(page)
        .getByRole("link", { name })
        .evaluate((link) => {
          const symbol = link.querySelector("svg");
          return {
            hasLine: getComputedStyle(link).borderTopColor !== "rgba(0, 0, 0, 0)",
            isFilled: symbol !== null && getComputedStyle(symbol).fill !== "none",
          };
        });
    expect(await look("Games")).toEqual({ hasLine: true, isFilled: true });
    expect(await look("Lobby")).toEqual({ hasLine: false, isFilled: false });
  });

  test("but not while a game is open, which has its own way back", async ({ page }) => {
    await page.setViewportSize(SMALL);
    await open(page, "/play/sandbox");
    await expect(navigation(page)).toHaveCount(0);
    await page.getByRole("link", { name: "Back to the start page" }).click();
    await expect(page).toHaveURL("/");
    await expect(navigation(page)).toBeVisible();
  });
});

// [test:app-shell/fr-005#1]
test("A visitor collapses the sidebar, and it stays collapsed on the next page", async ({
  page,
}) => {
  await page.setViewportSize(LARGE);
  await open(page, "/");
  expect(await readNames(page)).toEqual(Object.keys(ALL));
  await expect(menuButton(page)).toBeHidden();
  const lobby = navigation(page).getByRole("link", { name: "Lobby" });
  await expect(lobby).toHaveAttribute("aria-current", "page");
  const readWidth = async () => (await navigation(page).boundingBox())?.width ?? 0;
  expect(await readWidth()).toBeGreaterThan(200);

  const collapse = page.getByRole("button", { name: "Collapse the sidebar" });
  await expect(collapse).toHaveAttribute("aria-expanded", "true");
  await collapse.click();
  await expect(collapse).toHaveAttribute("aria-expanded", "false");
  expect(await readWidth()).toBeLessThan(100);

  await navigation(page).getByRole("link", { name: "Shop" }).click();
  await expect(page).toHaveURL("/shop");
  expect(await readWidth()).toBeLessThan(100);
  await open(page, "/rankings");
  expect(await readWidth()).toBeLessThan(100);
  await expect(collapse).toHaveAttribute("aria-expanded", "false");
  expect(await readNames(page)).toEqual(Object.keys(ALL));

  // The names appear for the pointer and for the focus.
  const games = navigation(page).getByRole("link", { name: "Games" });
  const readNameWidth = async () => (await games.getByText("Games").boundingBox())?.width ?? 0;
  await page.mouse.move(800, 400);
  expect(await readNameWidth()).toBeLessThan(2);
  // A finger cannot hover.
  if (await page.evaluate(() => matchMedia("(hover: hover)").matches)) {
    await games.hover();
    expect(await readNameWidth()).toBeGreaterThan(40);
    await page.mouse.move(800, 400);
  }
  await expect.poll(readNameWidth).toBeLessThan(2);
  await lobby.focus();
  await page.keyboard.press("Tab");
  await expect(games).toBeFocused();
  expect(await readNameWidth()).toBeGreaterThan(40);
});

// [test:app-shell/fr-005-resize#1]
test("The window goes from 1100 to 900 pixels while a field contains text", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await open(page, PARTS);
  const field = page.getByRole("textbox", { name: "A field" });
  await field.fill("Half a scarf");
  expect(await readNames(page)).toEqual(Object.keys(ALL));

  await page.setViewportSize({ width: 900, height: 800 });
  await expect.poll(() => readNames(page)).toEqual(Object.keys(BAR));
  await expect(field).toHaveValue("Half a scarf");
  await expect(field).toBeFocused();
});

/** The links that one activation reaches, by their names. */
async function readLinks(page: Page): Promise<Record<string, string | null>> {
  const links = await page
    .getByRole("navigation")
    .getByRole("link")
    .filter({ visible: true })
    .evaluateAll((elements) =>
      elements.map((link) => [link.textContent, link.getAttribute("href")]),
    );
  return Object.fromEntries(links);
}

// [test:app-shell/sc-002#1]
test.describe("Every destination is at most two activations away", () => {
  for (const start of PAGES) {
    test(`from ${start}`, async ({ page }) => {
      await page.setViewportSize(LARGE);
      await open(page, start);
      expect(await readLinks(page)).toMatchObject(ALL);

      await page.setViewportSize(SMALL);
      expect(await readLinks(page)).toMatchObject(BAR);
      // The menu is the first activation, and its entry the second one.
      await menuButton(page).click();
      expect(await readLinks(page)).toMatchObject(ALL);
      const [name, path] = start === "/shop" ? ["Rankings", "/rankings"] : ["Shop", "/shop"];
      await page.getByRole("link", { name }).click();
      await expect(page).toHaveURL(path);
    });
  }
});

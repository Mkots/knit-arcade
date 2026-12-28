import { expect, type Locator, type Page } from "@playwright/test";

import { WEB } from "./addresses.ts";

/** The page with every shared part. */
export const PARTS = "/test/parts";

/** Every page of the shell that a visitor can open without an account. The wallet needs one, and has tests of its own. */
export const PAGES = [
  "/",
  "/games",
  "/tournaments",
  "/rewards",
  "/profile",
  "/rankings",
  "/shop",
  "/progress",
  "/settings",
  "/season",
  PARTS,
] as const;

export const SMALL = { width: 1023, height: 800 };
export const LARGE = { width: 1024, height: 800 };

/** The navigation that the visitor sees: the bar or the sidebar. */
export const navigation = (page: Page): Locator =>
  page.getByRole("navigation", { name: "Main navigation" });

export const menuButton = (page: Page): Locator => page.getByRole("button", { name: "Menu" });

/** Opens a page, and waits until the application reacts to the visitor. */
export async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  // The shell tells the browser the height of its lower edge as soon as it runs.
  await expect(page.locator('html[style*="scroll-padding"]')).toBeAttached();
}

export async function storePreferences(page: Page, preferences: object): Promise<void> {
  const value = encodeURIComponent(JSON.stringify({ v: 1, ...preferences }));
  await page.context().addCookies([{ name: "knit_preferences", value, url: WEB }]);
}

/** Makes the window as high as the page. The check takes a control for too small while the bar at the bottom covers a part of it. */
export async function showEverything(page: Page): Promise<void> {
  // A ranking grows with the players of other tests, and a link at the lower edge would count as covered.
  const { width, height } = await page.evaluate(() => ({
    width: innerWidth,
    height: document.documentElement.scrollHeight,
  }));
  await page.setViewportSize({ width, height: Math.max(height, 3000) });
}

/** How many pixels are only reachable by scrolling sideways. */
export async function readOverflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

/** The visitor comes back to the page from another one. */
export async function comeBack(page: Page): Promise<void> {
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true })),
  );
}

const MOST_CONTROLS = 100;

/** Presses Tab until this control has the focus. */
export async function tabTo(page: Page, control: Locator): Promise<void> {
  await expect(control).toBeVisible();
  const isFocused = () => control.evaluate((element) => element === document.activeElement);
  for (let count = 0; count < MOST_CONTROLS; count += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one key after the other
    await page.keyboard.press("Tab");
    // oxlint-disable-next-line no-await-in-loop
    if (await isFocused()) return;
  }
  await expect(control).toBeFocused();
}

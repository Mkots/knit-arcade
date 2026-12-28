import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { LARGE, open, PARTS } from "@knit-arcade/browser/shell";
import type { Page } from "@playwright/test";

const YEAR_SECONDS = 365 * 24 * 60 * 60;
const LIGHT = "rgb(251, 244, 230)";
const DARK = "rgb(33, 25, 19)";

const background = (page: Page) => page.locator("body");
const readCookie = async (page: Page) =>
  (await page.context().cookies()).find(({ name }) => name === "knit_preferences");

// [test:app-shell/fr-002#1]
test("A visitor chooses the dark theme, and the open page changes at once", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page, "/settings");
  await expect(page.getByRole("radio", { name: "Like the device" }).first()).toBeChecked();
  await expect(background(page)).toHaveCSS("background-color", LIGHT);
  await page.evaluate(() => Object.assign(window, { isSameDocument: true }));

  await page.getByRole("radio", { name: "Dark" }).check();
  await expect(background(page)).toHaveCSS("background-color", DARK);
  // A choice wins over the device.
  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByRole("radio", { name: "Light" }).check();
  await expect(background(page)).toHaveCSS("background-color", LIGHT);

  // Without one, the open page follows the device.
  await page.getByRole("group", { name: "Theme" }).getByText("Like the device").click();
  await expect(background(page)).toHaveCSS("background-color", DARK);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(background(page)).toHaveCSS("background-color", LIGHT);
  expect(await page.evaluate(() => "isSameDocument" in window)).toBe(true);
});

/** The settings page and the sidebar show what was chosen. */
async function expectChoices(page: Page): Promise<void> {
  await open(page, "/settings");
  await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await expect(page.getByRole("radio", { name: "Reduced" })).toBeChecked();
  await expect(page.getByRole("button", { name: "Collapse the sidebar" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
}

// [test:app-shell/fr-020#1]
test("Preferences survive a reload, signing in and signing out for a year, and reach a game", async ({
  page,
}) => {
  await page.setViewportSize(LARGE);
  await open(page, "/settings");
  await page.getByRole("radio", { name: "Dark" }).check();
  await page.getByRole("checkbox", { name: "Games may play sounds" }).uncheck();
  await page.getByRole("radio", { name: "Reduced" }).check();
  await page.getByRole("button", { name: "Collapse the sidebar" }).click();

  await expectChoices(page);
  await registerPlayer(page);
  await expectChoices(page);
  await open(page, "/account");
  await page.getByRole("button", { name: "Sign out on this device" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expectChoices(page);

  // Nothing in it says who the player was.
  const cookie = await readCookie(page);
  expect(cookie).toMatchObject({ path: "/", sameSite: "Lax", httpOnly: false });
  const lifetime = (cookie?.expires ?? 0) - Date.now() / 1000;
  expect(Math.abs(lifetime - YEAR_SECONDS)).toBeLessThan(60);
  expect(JSON.parse(decodeURIComponent(cookie?.value ?? ""))).toEqual({
    v: 1,
    theme: "dark",
    sound: false,
    motion: "reduced",
    sidebar: "collapsed",
  });

  await open(page, PARTS);
  const effective = page.locator("main data");
  await expect
    .poll(async () => JSON.parse((await effective.getAttribute("value")) ?? ""))
    .toEqual({ locale: "en", theme: "dark", sound: false, reducedMotion: true });
});

test("The language that a visitor chose before is offered as a link", async ({ page }) => {
  await open(page, "/settings");
  await page.getByRole("link", { name: "Marked English" }).click();
  await expect(page).toHaveURL("/en-XA/settings");
  await open(page, "/settings");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("link", { name: "Read this page in Marked English" }).click();
  await expect(page).toHaveURL("/en-XA/settings");
});

// [test:app-shell/fr-020-refused#1]
test("The browser refuses to store preferences", async ({ page }) => {
  // As the browser does it when a visitor blocks cookies: writing changes nothing.
  await page.addInitScript(() => {
    Object.defineProperty(document, "cookie", { get: () => "", set: () => {} });
  });
  await page.emulateMedia({ colorScheme: "light" });
  await open(page, "/settings");
  await page.getByRole("radio", { name: "Dark" }).check();
  await expect(background(page)).toHaveCSS("background-color", DARK);
  await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();
  expect(await readCookie(page)).toBeUndefined();

  await open(page, "/settings");
  await expect(background(page)).toHaveCSS("background-color", LIGHT);
  await expect(page.getByRole("radio", { name: "Like the device" }).first()).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Games may play sounds" })).toBeChecked();
});

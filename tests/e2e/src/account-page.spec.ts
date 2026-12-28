import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import {
  createEmail,
  expect,
  PASSWORD,
  registerPlayer,
  sendCredentials,
  test,
} from "@knit-arcade/browser/player";
import type { Locator, Page } from "@playwright/test";

import { waitForLink } from "./mailbox.ts";

const NEW_PASSWORD = `goat ${randomUUID()}`;

const part = (page: Page, name: string): Locator => page.getByRole("region", { name, exact: true });

// [test:player-identity/fr-017-page#1]
test("The page of the deletion says what is lost, asks for the password, and can be cancelled", async ({
  page,
  context,
}) => {
  // The check for barriers needs the final colors, and not those of a dialog that appears.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const email = await registerPlayer(page);
  const open = page.getByRole("button", { name: "Delete the account", exact: true });
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Delete the account for good?" });
  await expect(dialog.getByRole("listitem")).toHaveText([
    /nickname/,
    /beads, stitches and items/,
    /level, achievements, places and saved games/,
  ]);
  await expect(dialog.getByText("nobody can bring it back")).toBeVisible();
  await expect(dialog.getByText(/^Backups .* until they expire\.$/)).toBeVisible();
  expect(await findAccessibilityViolations(page)).toEqual([]);

  // Neither way out changes anything.
  await dialog.getByLabel("Current password").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Keep the account" }).click();
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
  await open.click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(page.getByText(email)).toBeVisible();

  await open.click();
  const secret = dialog.getByLabel("Current password");
  await expect(secret).toHaveValue("");
  await secret.fill(NEW_PASSWORD);
  await dialog.getByRole("button", { name: "Delete my account" }).click();
  await expect(secret).toHaveAccessibleDescription("This is not your current password.");
  await expect(secret).toBeFocused();

  const other = await context.newPage();
  await other.goto("/account");
  await expect(other.getByText(email)).toBeVisible();
  await secret.fill(PASSWORD);
  await secret.press("Enter");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Create an account" })).toBeVisible();
  await expect(other.getByText(email)).toHaveCount(0);
  await registerPlayer(page, email);
});

test("A player changes the password and stays signed in here", async ({ page }) => {
  const email = await registerPlayer(page);
  const section = part(page, "Password");
  const send = async (current: string, next: string): Promise<void> => {
    await section.getByLabel("Current password").fill(current);
    await section.getByLabel("New password").fill(next);
    await section.getByRole("button").click();
  };
  await send(NEW_PASSWORD, NEW_PASSWORD);
  await expect(section.getByLabel("Current password")).toHaveAccessibleDescription(
    "This is not your current password.",
  );
  await send(PASSWORD, "nine char");
  await expect(section.getByLabel("New password")).toHaveAccessibleDescription(/too short/);
  await send(PASSWORD, NEW_PASSWORD);
  await expect(section.getByRole("status")).toHaveText("Your new password is set.");
  await page.reload();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByRole("button", { name: "Sign out on this device" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/sign-in?to=/account");
  await sendCredentials(page, { email, password: NEW_PASSWORD });
  await expect(page.getByText(email)).toBeVisible();
});

test("A player changes the address, which takes effect in the new mailbox", async ({ page }) => {
  const email = await registerPlayer(page);
  const section = part(page, "Email address");
  await section.getByRole("button", { name: "Send the link for confirmation again" }).click();
  await expect(section.getByRole("status")).toContainText("on its way");

  const changed = createEmail();
  const send = async (address: string): Promise<void> => {
    await section.getByLabel("New email address").fill(address);
    await section.getByLabel("Current password").fill(PASSWORD);
    await section.getByRole("button", { name: "Change the address" }).click();
  };
  await send(email);
  await expect(section.getByLabel("New email address")).toHaveAccessibleDescription(/not a valid/);
  await send(changed);
  await expect(section.getByText(`You asked for ${changed}.`)).toBeVisible();
  await expect(section.getByText(email)).toBeVisible();

  await page.goto(await waitForLink(changed, "/confirm-email"));
  await page.getByRole("button", { name: "Confirm the address" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("is confirmed");
  await page.getByRole("link", { name: "To your account" }).click();
  await expect(section.getByText(changed)).toBeVisible();
  await expect(section.getByText("Confirmed", { exact: true })).toBeVisible();
  await expect(page.getByText(email)).toHaveCount(0);
});

test("A player downloads the data as one file", async ({ page }) => {
  const email = await registerPlayer(page);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download my data" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^knit-arcade-\d{4}-\d\d-\d\d\.json$/);
  const content: unknown = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(content).toMatchObject({ format: 1, modules: { account: { email } } });
  await expect(page.getByText(email)).toBeVisible();
});

test.describe("The five pages of accounts have no known barrier", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`in the ${colorScheme} theme`, async ({ page }) => {
      // The check needs the final colors, and not those of a movement.
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      const width = await page.evaluate(() => innerWidth);
      // The bar at the bottom would cover a part of the page.
      await page.setViewportSize({ width, height: 4000 });
      const link = `#token=${"x".repeat(43)}`;
      const paths = ["/register", "/sign-in", "/reset-password", "/confirm-email"];
      for (const path of [...paths, `/reset-password${link}`, `/confirm-email${link}`]) {
        await page.goto("about:blank");
        await page.goto(path);
        await expect(page.locator("form button:disabled")).toHaveCount(0);
        expect(await findAccessibilityViolations(page), path).toEqual([]);
        await expect(page.locator("h1")).toHaveCount(1);
        const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
        expect(scrollWidth, path).toBe(clientWidth);
      }
      await registerPlayer(page);
      expect(await findAccessibilityViolations(page)).toEqual([]);
    });
  }
});

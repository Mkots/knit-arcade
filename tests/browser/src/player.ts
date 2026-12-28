import { randomBytes, randomUUID } from "node:crypto";

import { test as base, expect, type Page } from "@playwright/test";

export { expect };

/** Follows all rules. Every account of the tests has it. */
export const PASSWORD = `sheep ${randomUUID()}`;
export const NICKNAME = /^[A-Z][a-z]+[A-Z][a-z]+\d{4}$/;

/** A network address that nobody else has, as the proxy of production writes it. Otherwise the limits of tests would meet. */
export const createNetwork = () => ({
  "x-forwarded-for": `10.${[...randomBytes(3)].join(".")}`,
});

export const test = base.extend({
  context: async ({ context }, use) => {
    await context.setExtraHTTPHeaders(createNetwork());
    await use(context);
  },
});

export function createEmail(): string {
  return `purl-${randomUUID()}@example.com`;
}

/** Fills in the form of the open page and sends it. */
export async function sendCredentials(
  page: Page,
  { email, password = PASSWORD }: { readonly email: string; readonly password?: string },
): Promise<void> {
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.locator("form").getByRole("button").click();
}

/** Makes the browser forget its session. An open page would notice it, and load again while the test goes on. */
export async function loseSession(page: Page): Promise<void> {
  await page.goto("about:blank");
  await page.context().clearCookies();
}

/** Follows an entry of the menu of the account in the header. */
export async function followAccountMenu(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByRole("navigation", { name: "Account" }).getByRole("link", { name }).click();
}

/** Registers a player, whose account page is open afterwards. */
export async function registerPlayer(page: Page, email = createEmail()): Promise<string> {
  await page.goto("/register?to=/account");
  await sendCredentials(page, { email });
  await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  return email;
}

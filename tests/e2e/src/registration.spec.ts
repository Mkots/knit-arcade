import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { WEB } from "@knit-arcade/browser/addresses";
import {
  createEmail,
  createNetwork,
  expect,
  followAccountMenu,
  NICKNAME,
  PASSWORD,
  registerPlayer,
  sendCredentials,
  test,
} from "@knit-arcade/browser/player";
import type { Page } from "@playwright/test";

const REGISTER = `${WEB}/api/v1/auth/register`;

async function expectPlayer(page: Page): Promise<void> {
  await expect(page).toHaveURL("/");
  await expect(page.getByText(/^Hello, /)).toHaveText(/^Hello, [A-Z][a-z]+[A-Z][a-z]+\d{4}$/);
}

// [test:player-identity/fr-001#1]
test("A guest registers with address and password and is a player with a nickname", async ({
  page,
}) => {
  const email = createEmail();
  await page.goto("/register");
  await expect(page.locator("input")).toHaveCount(2);
  await sendCredentials(page, { email });
  await expectPlayer(page);
  await page.reload();
  await expectPlayer(page);

  await followAccountMenu(page, "Your account");
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByText("Not confirmed yet")).toBeVisible();
  await expect(page.locator("dd").first()).toHaveText(NICKNAME);
});

test("A registration returns to the page that asked for it, and never to another site", async ({
  page,
}) => {
  await registerPlayer(page);
  await expect(page).toHaveURL("/account");
  await page.goto("/register?to=//evil.example/play");
  await sendCredentials(page, { email: createEmail() });
  await expectPlayer(page);
});

// [test:player-identity/fr-001-pending#1]
test("The button is busy while a registration runs, and a second press sends nothing", async ({
  page,
}) => {
  const answer = Promise.withResolvers<void>();
  let requests = 0;
  await page.route(REGISTER, async (route) => {
    requests += 1;
    await answer.promise;
    await route.continue();
  });
  await page.goto("/register");
  await sendCredentials(page, { email: createEmail() });
  const button = page.locator("form").getByRole("button");
  await expect(button).toHaveText("Creating the account…");
  await expect(button).toHaveAttribute("aria-busy", "true");
  await button.click({ force: true });
  await page.getByLabel("Password").press("Enter");
  answer.resolve();
  await expectPlayer(page);
  expect(requests).toBe(1);
});

test("A repeated attempt keeps its key until the platform has decided", async ({ page }) => {
  const keys: (string | undefined)[] = [];
  await page.route(REGISTER, async (route) => {
    keys.push(route.request().headers()["idempotency-key"]);
    // The first request arrives, and its answer is lost.
    if (keys.length === 1) await route.fetch();
    if (keys.length === 1) await route.abort();
    else await route.continue();
  });
  const email = createEmail();
  await page.goto("/register");
  await sendCredentials(page, { email });
  const alert = page.getByRole("alert");
  await expect(alert).toHaveText("The arcade does not answer at the moment. Please try again.");
  await expect(alert).toBeFocused();
  await sendCredentials(page, { email });
  await expectPlayer(page);

  await page.goto("/register");
  await sendCredentials(page, { email });
  await expect(page.getByLabel("Email address")).toBeFocused();
  await sendCredentials(page, { email: createEmail() });
  await expectPlayer(page);
  expect(keys[1]).toBe(keys[0]);
  expect(new Set(keys).size).toBe(3);
});

/** The field has the focus and says what is wrong with it. */
async function expectFieldFailure(page: Page, label: string, failure: RegExp): Promise<void> {
  const field = page.getByLabel(label);
  await expect(field).toHaveAccessibleDescription(failure);
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toBeFocused();
  await expect(page.getByLabel("Password")).toHaveValue("");
}

// [test:player-identity/fr-003-form#1]
test("The form says that an address is taken or not valid, and keeps it", async ({
  page,
  browser,
}) => {
  const other = await browser.newContext({ baseURL: WEB, extraHTTPHeaders: createNetwork() });
  const email = await registerPlayer(await other.newPage());
  await other.close();

  await page.goto("/register");
  for (const [address, failure] of [
    [email.toUpperCase(), /^This address belongs to an account already/],
    ["purl@example", /^This is not a valid email address/],
    [`${"p".repeat(250)}@example.com`, /^This address is too long/],
  ] as const) {
    await sendCredentials(page, { email: address });
    await expectFieldFailure(page, "Email address", failure);
    await expect(page.getByLabel("Email address")).toHaveValue(address);
    expect(await findAccessibilityViolations(page)).toEqual([]);
  }
});

// [test:player-identity/fr-004-form#1]
test("The form names the broken rule of a password at its field", async ({ page }) => {
  const email = createEmail();
  await page.goto("/register");
  for (const [password, failure] of [
    ["", /^Enter a password/],
    ["nine char", /^This password is too short/],
    ["s".repeat(129), /^This password is too long/],
    ["1q2w3e4r5t", /^Many people use this password/],
    [email, /^The password must not be your address/],
  ] as const) {
    await sendCredentials(page, { email, password });
    await expectFieldFailure(page, "Password", failure);
    await expect(page.getByLabel("Email address")).toHaveValue(email);
  }
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel("Password").press("Enter");
  await expectPlayer(page);
});

// [test:player-identity/sc-001#1]
test.describe("From the start page to the lobby as a player with exactly two fields", () => {
  test("A guest registers with the keyboard alone", async ({ page }) => {
    await page.goto("/");
    const focused = page.locator(":focus");
    const tabTo = async (name: string): Promise<void> => {
      await expect(async () => {
        await page.keyboard.press("Tab");
        await expect(focused).toHaveAccessibleName(name, { timeout: 100 });
      }).toPass();
    };
    await tabTo("Create an account");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Create an account" })).toBeVisible();
    await expect(page.locator("input")).toHaveCount(2);
    await expect(page.locator("form").getByRole("button")).toBeEnabled();
    await tabTo("Email address");
    await page.keyboard.type(createEmail());
    await page.keyboard.press("Tab");
    await expect(focused).toHaveAccessibleName("Password");
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press("Tab");
    await expect(focused).toHaveAccessibleName("Create the account");
    await page.keyboard.press("Enter");
    await expectPlayer(page);
  });

  test("A guest registers on a page 320 pixels wide", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const expectToFit = async (): Promise<void> => {
      const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
      expect(scrollWidth).toBe(clientWidth);
    };
    await page.goto("/");
    await expectToFit();
    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page.locator("input")).toHaveCount(2);
    await expectToFit();
    await sendCredentials(page, { email: createEmail() });
    await expectPlayer(page);
    await expectToFit();
    await followAccountMenu(page, "Your account");
    await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
    await expectToFit();
  });
});

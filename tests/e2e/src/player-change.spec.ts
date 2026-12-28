import { WEB } from "@knit-arcade/browser/addresses";
import {
  createEmail,
  createNetwork,
  expect,
  registerPlayer,
  sendCredentials,
  test,
} from "@knit-arcade/browser/player";
import type { BrowserContext, Page } from "@playwright/test";

const signOutHere = (page: Page) =>
  page.getByRole("button", { name: "Sign out on this device" }).click();

/** The page is that of a guest, and nothing of the player is left in it. */
async function expectGuest(page: Page, email: string): Promise<void> {
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page).toHaveURL("/sign-in?to=%2Faccount");
  expect(await page.content()).not.toContain(email);
}

async function openAccount(context: BrowserContext, email: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto("/account");
  await expect(page.getByText(email)).toBeVisible();
  return page;
}

/** What a browser tells a page when somebody looks at it again. */
const lookAt = (page: Page) =>
  page.evaluate(() => {
    dispatchEvent(new Event("focus"));
    dispatchEvent(new Event("visibilitychange"));
  });

// [test:player-identity/fr-021#1]
test.describe("Another tab shows no data of the player before", () => {
  test("after a sign-out", async ({ page, context }) => {
    const email = await registerPlayer(page);
    const other = await openAccount(context, email);
    await signOutHere(page);
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
    // Nobody touches the other tab.
    await expectGuest(other, email);

    // The way back does not lead to the page of the player either.
    await page.goBack();
    await expectGuest(page, email);
    const marker = await page.evaluate(() => Object.values(localStorage));
    expect(marker).toEqual([expect.stringMatching(/^[\da-f-]{36}$/)]);
  });

  test("after another player signed in", async ({ page, context }) => {
    const first = await registerPlayer(page);
    const other = await openAccount(context, first);
    const second = await registerPlayer(page, createEmail());
    await expect(other.getByText(second)).toBeVisible();
    expect(await other.content()).not.toContain(first);
  });

  test.describe("without a storage in the browser", () => {
    test.beforeEach(async ({ context }) => {
      await context.addInitScript(() => {
        Object.defineProperty(window, "localStorage", {
          get: () => {
            throw new DOMException("Denied", "SecurityError");
          },
        });
      });
    });

    test("when it is looked at after a sign-out", async ({ page, context }) => {
      const email = await registerPlayer(page);
      const other = await openAccount(context, email);
      await signOutHere(page);
      await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
      await lookAt(other);
      await expectGuest(other, email);
    });

    test("when it is looked at after another player signed in", async ({ page, context }) => {
      const first = await registerPlayer(page);
      const other = await openAccount(context, first);
      const second = await registerPlayer(page, createEmail());
      await lookAt(other);
      await expect(other.getByText(second)).toBeVisible();
      expect(await other.content()).not.toContain(first);
    });

    test("when a page of a guest is looked at after a sign-in", async ({ page, context }) => {
      const email = await registerPlayer(page);
      await signOutHere(page);
      const answered = context.waitForEvent("response", (response) =>
        response.url().endsWith("/api/v1/account"),
      );
      const other = await context.newPage();
      await other.goto("/");
      await answered;
      await page.goto("/sign-in");
      await sendCredentials(page, { email });
      await expect(page.getByText(/^Hello, /)).toBeVisible();
      await expect(other.getByRole("link", { name: "Sign in" })).toBeVisible();
      await expect(async () => {
        await lookAt(other);
        await expect(other.getByText(/^Hello, /)).toBeVisible({ timeout: 1000 });
      }).toPass();
    });
  });
});

// [test:player-identity/fr-021-elsewhere#1]
test("A session that was ended on another device clears the open page with its next request", async ({
  page,
  browser,
}) => {
  const email = await registerPlayer(page);
  const device = await browser.newContext({ baseURL: WEB, extraHTTPHeaders: createNetwork() });
  const elsewhere = await device.newPage();
  await elsewhere.goto("/sign-in?to=/account");
  await sendCredentials(elsewhere, { email });
  await elsewhere.getByRole("button", { name: "Sign out on all devices" }).click();
  await expect(elsewhere.getByRole("link", { name: "Sign in" })).toBeVisible();
  await device.close();

  await expect(page.getByText(email)).toBeVisible();
  await lookAt(page);
  await expectGuest(page, email);
});

import { randomUUID } from "node:crypto";

import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { SANDBOX, WEB } from "@knit-arcade/browser/addresses";
import {
  createEmail,
  expect,
  loseSession,
  registerPlayer,
  sendCredentials,
  test,
} from "@knit-arcade/browser/player";
import { showEverything } from "@knit-arcade/browser/shell";

/** The sandbox under another host, as games have in production. Cookies do not tell ports of one host apart. */
const GAME = SANDBOX.replace("localhost", "sandbox.localhost");
const COOKIE = "__Host-knit_session";

// [test:player-identity/fr-007#1]
test("Scripts and games do not see the sign-in session", async ({ page, context }) => {
  await registerPlayer(page);
  const cookie = (await context.cookies(WEB)).find(({ name }) => name === COOKIE);
  expect(cookie).toMatchObject({
    value: expect.stringMatching(/^[\w-]{43}$/),
    domain: "localhost",
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
  });
  const token = cookie?.value ?? "missing";
  expect(await page.evaluate(() => document.cookie)).not.toContain(COOKIE);
  expect(await page.content()).not.toContain(token);
  const stored = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  expect(stored).not.toContain(token);

  // A game inside of a page of the platform.
  const loaded = page.waitForRequest(`${GAME}/`);
  await page.evaluate((address) => {
    const frame = document.createElement("iframe");
    frame.src = address;
    document.body.append(frame);
  }, `${GAME}/`);
  const headers = await (await loaded).allHeaders();
  expect(headers["host"]).toBe(new URL(GAME).host);
  expect(headers["cookie"]).toBeUndefined();
  await expect.poll(() => page.frame({ url: `${GAME}/` })?.url()).toBeDefined();
  const frame = page.frame({ url: `${GAME}/` });
  expect(await frame?.evaluate(() => document.cookie)).toBe("");

  // The game may try, but its origin is not that of the platform.
  const attempt = page.waitForResponse(`${WEB}/api/v1/auth/sign-out`);
  await frame?.evaluate(async (address) => {
    const init = { method: "POST", credentials: "include", mode: "no-cors" } as const;
    await fetch(address, init).catch(() => undefined);
  }, `${WEB}/api/v1/auth/sign-out`);
  expect((await attempt).status()).toBe(403);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
});

// [test:player-identity/fr-006-required#1]
test("A guest who opens the account page signs in and returns to it", async ({ page }) => {
  const email = await registerPlayer(page);
  await loseSession(page);
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText(email)).toHaveCount(0);

  await sendCredentials(page, { email, password: `another ${randomUUID()}` });
  await expect(page.getByRole("alert")).toHaveText("The address or the password is wrong.");
  await expect(page.getByLabel("Email address")).toHaveValue(email);
  await sendCredentials(page, { email });
  await expect(page).toHaveURL("/account");
  await expect(page.getByText(email)).toBeVisible();
});

/** What the platform answers to the right password of a blocked account. */
const blocked = (blockedUntil: string | null) => ({
  status: 403,
  json: {
    error: { code: "account_blocked", message: "", requestId: "1", details: { blockedUntil } },
  },
});

test("A sign-in to a blocked account says until when", async ({ page }) => {
  await page.goto("/sign-in");
  for (const [end, text] of [
    ["2027-02-01T12:00:00.000Z", /^This account is blocked until .*Feb.* 2027.*\.$/],
    [null, /^This account is blocked until further notice\.$/],
  ] as const) {
    // Only administrators can block, and the CMS is not part of this test.
    await page.route("**/api/v1/auth/sign-in", (route) => route.fulfill(blocked(end)), {
      times: 1,
    });
    await sendCredentials(page, { email: createEmail() });
    await expect(page.locator("form").getByRole("alert")).toHaveText(text);
  }
});

test("A page of a player is never stored", async ({ page }) => {
  await registerPlayer(page);
  for (const path of [
    "/",
    "/account",
    "/sign-in",
    "/register",
    "/reset-password",
    "/confirm-email",
  ]) {
    const response = await page.goto(path);
    expect(response?.headers()["cache-control"], path).toBe("private, no-store");
  }
});

test("The pages of accounts have no known barrier", async ({ page }) => {
  await page.goto("/register");
  expect(await findAccessibilityViolations(page)).toEqual([]);
  await page.goto("/sign-in");
  await sendCredentials(page, { email: createEmail() });
  await expect(page.getByRole("alert")).toBeFocused();
  expect(await findAccessibilityViolations(page)).toEqual([]);
  await registerPlayer(page);
  await showEverything(page);
  expect(await findAccessibilityViolations(page)).toEqual([]);
});

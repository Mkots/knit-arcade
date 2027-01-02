import { randomUUID } from "node:crypto";

import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { WEB } from "@knit-arcade/browser/addresses";
import {
  createNetwork,
  expect,
  registerPlayer,
  sendCredentials,
  test,
} from "@knit-arcade/browser/player";
import type { Page } from "@playwright/test";

import { waitForLink } from "./mailbox.ts";

const NEW_PASSWORD = `goat ${randomUUID()}`;

const submit = (page: Page) => page.locator("form").getByRole("button");

async function requestReset(page: Page, email: string): Promise<void> {
  await page.getByLabel("Email address").fill(email);
  await submit(page).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("an email is on its way");
}

test("A player who forgot the password sets a new one, and all pages of this browser notice it", async ({
  page,
  context,
}) => {
  const email = await registerPlayer(page);
  const other = await context.newPage();
  await other.goto("/reset-password");
  await requestReset(other, email);
  await other.goto(await waitForLink(email, "/reset-password"));
  // The secret does not stay where a history or a picture of the screen would show it.
  await expect(other).toHaveURL("/reset-password");
  await other.getByLabel("New password").fill("nine char");
  await submit(other).click();
  await expect(other.getByLabel("New password")).toHaveAccessibleDescription(/too short/);
  await other.getByLabel("New password").fill(NEW_PASSWORD);
  await submit(other).click();

  await expect(other).toHaveURL("/sign-in?after=reset");
  await expect(other.getByText("Your new password is set. Sign in with it.")).toBeVisible();
  await expect(page.getByText(email)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await sendCredentials(other, { email, password: NEW_PASSWORD });
  await expect(other.getByText(/^Hello, /)).toBeVisible();
});

// [test:player-identity/fr-010-page#1]
test("The page for a used or expired link offers a new one", async ({ page, browser }) => {
  const email = await registerPlayer(page);
  const guest = await browser.newContext({ baseURL: WEB, extraHTTPHeaders: createNetwork() });
  const visitor = await guest.newPage();
  await visitor.goto("/sign-in");
  await visitor.getByRole("link", { name: "Did you forget your password?" }).click();
  // The form of the sign-in also asks for an email address.
  await expect(submit(visitor)).toHaveText("Send the link");
  await requestReset(visitor, email);
  const link = await waitForLink(email, "/reset-password");

  await visitor.goto(link);
  await visitor.getByLabel("New password").fill(NEW_PASSWORD);
  await submit(visitor).click();
  await expect(visitor).toHaveURL("/sign-in?after=reset");

  // The platform gives the same answer for a link that was used and for one that is too old.
  for (const address of [link, `${WEB}/reset-password#token=${"x".repeat(43)}`]) {
    await visitor.goto(address);
    await visitor.getByLabel("New password").fill(`duck ${randomUUID()}`);
    await submit(visitor).click();
    const alert = visitor.getByRole("main").getByRole("alert");
    await expect(alert).toContainText("This link does not work any more.");
    expect(await findAccessibilityViolations(visitor)).toEqual([]);
    await requestReset(visitor, email);
  }
  // A mail program may have cut the link.
  await visitor.goto("/reset-password#token=short");
  await expect(visitor.getByRole("main").getByRole("alert")).toContainText(
    "does not work any more",
  );
  await expect(visitor.getByLabel("Email address")).toBeVisible();
  await guest.close();
});

// [test:player-identity/fr-012-page#1]
test("A mail scanner opens a confirmation link and never presses the button", async ({
  page,
  browser,
}) => {
  const email = await registerPlayer(page);
  const link = await waitForLink(email, "/confirm-email");
  const device = await browser.newContext({ baseURL: WEB, extraHTTPHeaders: createNetwork() });
  const scanner = await device.newPage();
  const requests: string[] = [];
  scanner.on("request", (request) => {
    requests.push(`${request.method()} ${request.url()} ${request.postData() ?? ""}`);
  });
  const token = link.split("=")[1] ?? "missing";
  await scanner.goto(link);
  const button = scanner.getByRole("button", { name: "Confirm the address" });
  await expect(button).toBeEnabled();
  await scanner.waitForLoadState("networkidle");
  // Opening the page sent nothing about the link, and changed nothing.
  expect(requests.filter((request) => request.startsWith("POST"))).toEqual([]);
  expect(requests.join("\n")).not.toContain(token);
  await page.reload();
  await expect(page.getByText("Not confirmed yet")).toBeVisible();
  expect(await findAccessibilityViolations(scanner)).toEqual([]);

  // The link still works, on another device and without a sign-in.
  await button.click();
  const status = scanner.getByRole("main").getByRole("status");
  await expect(status).toHaveText("Your address is confirmed. Thank you!");
  // Only the fragment differs from the open page, so the browser would load nothing.
  await scanner.goto("about:blank");
  await scanner.goto(link);
  await button.click();
  await expect(status).toContainText("confirmed already");
  await page.reload();
  await expect(page.getByText("Confirmed", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Send the link/ })).toHaveCount(0);
  await scanner.goto(`/confirm-email#token=${"x".repeat(43)}`);
  await button.click();
  await expect(scanner.getByRole("main").getByRole("alert")).toContainText(
    "does not work any more",
  );
  await device.close();
});

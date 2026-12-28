import { CMS, CMS_PLATFORM } from "@knit-arcade/browser/addresses";
import { type Browser, expect, type Page } from "@playwright/test";

import { type AdministratorName, emailOf, passwordOf } from "./administrators.ts";

/** Lets the platform answer, keeps every request of the CMS waiting, or does its work and answers nothing. */
export async function setPlatform(state: "open" | "close" | "lose-answers"): Promise<void> {
  const { ok } = await fetch(`${CMS_PLATFORM}/test/${state}`);
  expect(ok).toBe(true);
}

/** Sends the form of the sign-in in a browser window of its own. */
export async function sendSignIn(browser: Browser, email: string, password: string): Promise<Page> {
  const context = await browser.newContext({ baseURL: CMS });
  const page = await context.newPage();
  await page.goto(`${CMS}/admin/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Login" }).click();
  return page;
}

export async function signIn(browser: Browser, name: AdministratorName): Promise<Page> {
  const page = await sendSignIn(browser, emailOf(name), passwordOf(name));
  await page.waitForURL(/\/admin\/?$/);
  return page;
}

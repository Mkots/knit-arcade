import { type Browser, expect, type Page, test } from "@playwright/test";

import { findAccessibilityViolations } from "../accessibility.ts";
import { CMS } from "../addresses.ts";
import { emailOf, passwordOf } from "./administrators.ts";

const SETTINGS = `${CMS}/admin/collections/settings/00000000-0000-7000-8000-000000000001`;

async function signIn(browser: Browser, email: string, password: string): Promise<Page> {
  const context = await browser.newContext({ baseURL: CMS });
  const page = await context.newPage();
  await page.goto(`${CMS}/admin/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Login" }).click();
  return page;
}

test("An owner invites somebody, who sets a password and is deactivated later", async ({
  browser,
}) => {
  const mara = await signIn(browser, emailOf("Mara"), passwordOf("Mara"));
  await mara.waitForURL(/\/admin\/?$/);
  await mara.goto(`${CMS}/admin/collections/administrators`);
  const form = mara.getByRole("form", { name: "Invite an administrator" });
  const email = `ada-${Date.now()}@knit-arcade.test`;
  await form.getByLabel("Name").fill("Ada");
  await form.getByLabel("Email address").fill(email);
  await form.getByRole("checkbox", { name: "Editor" }).check();
  await form.getByRole("button", { name: "Invite" }).click();
  const link = await form.getByLabel("Link for the password").inputValue();
  expect(
    await findAccessibilityViolations(mara, 'form[aria-label="Invite an administrator"]'),
  ).toEqual([]);

  const context = await browser.newContext({ baseURL: CMS });
  const ada = await context.newPage();
  await ada.goto(link);
  // The form of Payload takes over the input a moment after it was typed, and sends nothing before.
  await expect(async () => {
    for (const name of ["New Password", "Confirm Password"])
      await ada.getByRole("textbox", { name }).fill("Ada knits in tests");
    await ada.getByRole("button", { name: "Reset Password" }).click();
    await expect(ada.getByRole("heading", { name: "Welcome, Ada" })).toBeVisible({ timeout: 3000 });
  }).toPass();

  await mara.reload();
  await expect(mara.getByLabel("Link for the password")).toHaveCount(0);
  await mara.getByRole("row").filter({ hasText: email }).getByRole("link").first().click();
  const access = mara.getByRole("region", { name: "Access" });
  await access.getByRole("button", { name: "Deactivate" }).click();
  await expect(access.getByRole("button", { name: "Reactivate" })).toBeVisible();
  const again = await signIn(browser, email, "Ada knits in tests");
  await expect(again.getByText("The email address or the password is wrong")).toBeVisible();
  await Promise.all([mara, ada, again].map(async (page) => page.context().close()));
});

test("An administrator schedules a publication in UTC, and cancels it", async ({ browser }) => {
  const page = await signIn(browser, emailOf("Mara"), passwordOf("Mara"));
  await page.waitForURL(/\/admin\/?$/);
  await page.request.post(`${CMS}/api/settings`, { headers: { origin: CMS }, data: {} });
  await page.goto(SETTINGS);
  const publication = page.getByRole("region", { name: "Publication" });
  const schedule = publication.getByRole("button", { name: "Schedule" });
  // Before the page listens, it forgets the input.
  await expect(async () => {
    await publication.getByLabel("Publish at (UTC)").fill("2090-05-01T18:00");
    await expect(schedule).toBeEnabled({ timeout: 500 });
  }).toPass();
  await schedule.click();
  await expect(publication).toContainText("2090-05-01 18:00 UTC");
  expect(await findAccessibilityViolations(page, "section[aria-label=Publication]")).toEqual([]);
  await publication.getByRole("button", { name: /^Cancel/ }).click();
  await expect(publication.getByRole("button", { name: /^Cancel/ })).toHaveCount(0);
  await page.context().close();
});

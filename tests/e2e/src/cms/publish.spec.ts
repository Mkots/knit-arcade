import { type Browser, expect, type Page, test } from "@playwright/test";

import { findAccessibilityViolations } from "../accessibility.ts";
import { CMS, CMS_PLATFORM } from "../addresses.ts";
import { type AdministratorName, emailOf, passwordOf } from "./administrators.ts";

const SETTINGS = `${CMS}/admin/collections/settings/00000000-0000-7000-8000-000000000001`;

/** Lets the platform answer, or keeps every request of the CMS waiting. */
const setPlatform = async (state: "open" | "close") => {
  const { ok } = await fetch(`${CMS_PLATFORM}/test/${state}`);
  expect(ok).toBe(true);
};

test.afterEach(async () => setPlatform("open"));

/** Signs in, and opens the global settings with everything saved. */
async function openSettings(browser: Browser, name: AdministratorName): Promise<Page> {
  const context = await browser.newContext({ baseURL: CMS });
  const page = await context.newPage();
  await page.goto(`${CMS}/admin/login`);
  await page.getByLabel("Email").fill(emailOf(name));
  await page.getByLabel("Password", { exact: true }).fill(passwordOf(name));
  await page.getByRole("button", { name: "Login" }).click();
  await page.waitForURL(/\/admin\/?$/);

  // There is exactly one document, which the first test creates.
  await page.request.post(`${CMS}/api/settings`, { headers: { origin: CMS }, data: {} });
  await page.goto(SETTINGS);
  await expect(page.getByText(/^Based on version \d+$/)).toBeVisible();
  return page;
}

const save = async (page: Page) => page.getByRole("button", { name: "Save", exact: true }).click();
const contact = (page: Page) => page.getByLabel("Contact address");
const publication = (page: Page) => page.getByRole("region", { name: "Publication" });

async function readVersion(page: Page): Promise<number> {
  const text = await page.getByText(/^Based on version \d+$/).textContent();
  return Number(text?.replace("Based on version ", ""));
}

// [test:content-management/fr-009-shown#1]
test("The document shows sending, then accepted or the reasons at their fields", async ({
  browser,
}) => {
  const page = await openSettings(browser, "Mara");
  const version = await readVersion(page);
  const address = `help-${version}@knit-arcade.test`;
  const publish = publication(page).getByRole("button", { name: "Publish" });
  const state = publication(page).getByRole("status");

  await contact(page).fill(address);
  await expect(publish).toBeDisabled();
  await expect(publication(page)).toContainText("Save your changes before you publish");
  await save(page);
  await expect(page.getByText(`Based on version ${version + 1}`)).toBeVisible();

  await setPlatform("close");
  await publish.press("Enter");
  await expect(state).toContainText(`Version ${version + 1}: sending`);
  await setPlatform("open");
  await expect(state).toContainText(`Version ${version + 1}: accepted`, { timeout: 15_000 });

  await contact(page).fill("no address");
  await page.getByLabel("Notice on every page").fill("x".repeat(201));
  await save(page);
  await expect(page.getByText(`Based on version ${version + 2}`)).toBeVisible();
  await publish.click();
  await expect(state).toContainText(`Version ${version + 2}: refused`);
  await expect(state.getByRole("listitem")).toHaveCount(2);
  await expect(state).toContainText("contactEmail: ");
  await expect(state).toContainText("notice.en: ");
  await expect(publication(page)).toContainText(`In force: Version ${version + 1}: accepted`);
  for (const field of ["contactEmail", "notice"])
    await expect(page.getByRole("list", { name: `Refused: ${field}` })).toBeVisible();
  expect(await findAccessibilityViolations(page, "section[aria-label=Publication]")).toEqual([]);

  // The state is stored, and not only shown until the page is left.
  await page.reload();
  await expect(state).toContainText(`Version ${version + 2}: refused`);
  await page.context().close();
});

// [test:content-management/fr-008-input#1]
test("Two administrators save on top of the same version", async ({ browser }) => {
  const [mara, jonas] = [await openSettings(browser, "Mara"), await openSettings(browser, "Jonas")];
  const version = await readVersion(jonas);
  await contact(mara).fill(`mara-${version}@knit-arcade.test`);
  await save(mara);
  await expect(mara.getByText(`Based on version ${version + 1}`)).toBeVisible();

  const input = `jonas-${version}@knit-arcade.test`;
  await contact(jonas).fill(input);
  await save(jonas);
  const alert = jonas.getByRole("alert").filter({ hasText: "Mara saved version" });
  await expect(alert).toContainText(
    new RegExp(`Mara saved version ${version + 1} on \\d{4}-\\d\\d-\\d\\d \\d\\d:\\d\\d UTC`),
  );
  await expect(contact(jonas)).toHaveValue(input);
  await expect(jonas.getByRole("dialog")).toHaveCount(0);
  const link = alert.getByRole("link", { name: "Open the latest version in a new tab" });
  await expect(link).toHaveAttribute("href", new URL(SETTINGS).pathname);

  await alert.getByRole("button", { name: "Keep my input" }).click();
  await expect(jonas.getByText(`Based on version ${version + 1}`)).toBeVisible();
  await expect(alert).toHaveCount(0);
  await save(jonas);
  await expect(jonas.getByText(`Based on version ${version + 2}`)).toBeVisible();
  await expect(contact(jonas)).toHaveValue(input);
  await Promise.all([mara.context().close(), jonas.context().close()]);
});

import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { CMS } from "@knit-arcade/browser/addresses";
import { expect, test } from "@playwright/test";

import { signIn } from "./panel.ts";

const askWith = (token: string) =>
  fetch(`${CMS}/api/access-tokens/current`, { headers: { authorization: `Bearer ${token}` } });

// [test:cms-cli/fr-001-panel#1]
test("An administrator creates a token, sees it once, and revokes it", async ({ browser }) => {
  const page = await signIn(browser, "Jonas");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("link", { name: "Access tokens" }).click();
  const name = `Agent ${Date.now()}`;
  const form = page.getByRole("form", { name: "Create a token" });
  await expect(form.getByLabel("Lifetime in days")).toHaveValue("30");
  await expect(form.getByRole("checkbox")).toHaveCount(8);
  await form.getByRole("textbox", { name: "Name" }).fill(name);
  await form.getByRole("button", { name: "Create" }).click();
  await expect(form.getByRole("alert")).toHaveText("Choose at least one permission.");
  await form.getByRole("checkbox", { name: "content.edit" }).check();
  await form.getByRole("button", { name: "Create" }).click();

  await expect(form).toContainText("it cannot be shown again");
  const token = await form.getByLabel("Value of the token").inputValue();
  expect(token).toMatch(/^knitcms_/);
  await form.getByRole("button", { name: "Copy the token" }).click();
  await expect(form).toContainText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(token);
  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row).toContainText("Active");
  await expect(row).toContainText("Jonas");
  expect(await findAccessibilityViolations(page, ".arcade")).toEqual([]);

  await page.reload();
  await expect(row).toContainText("content.edit");
  await expect(page.getByLabel("Value of the token")).toHaveCount(0);
  expect(await page.content()).not.toContain(token);

  const accepted = await askWith(token);
  expect(accepted.status).toBe(200);
  expect(await accepted.json()).toMatchObject({
    name,
    administrator: { name: "Jonas" },
    permissions: ["content.edit"],
  });

  // Only with the keyboard, also through the question.
  await row.getByRole("button", { name: `Revoke ${name}` }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Revoke the token" });
  await expect(dialog).toContainText(name);
  expect(await findAccessibilityViolations(page, "dialog")).toEqual([]);
  await dialog.getByRole("button", { name: "Revoke the token" }).press("Enter");
  await expect(page.getByText(`${name} is revoked. 0 scheduled publications stay.`)).toBeFocused();
  await expect(row).toContainText("Revoked on");
  await expect(row.getByRole("button")).toHaveCount(0);
  expect((await askWith(token)).status).toBe(401);
  await page.context().close();
});

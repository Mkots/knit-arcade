import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { CMS, WEB } from "@knit-arcade/browser/addresses";
import { expect, test } from "@playwright/test";

import { signIn } from "./panel.ts";

test("A page is written with the keyboard, previewed and published", async ({ browser }) => {
  const page = await signIn(browser, "Mara");
  await page.goto(`${CMS}/admin/collections/pages/create`);
  await page.getByLabel("Address").fill(`help-${Date.now()}`);
  await page.getByRole("textbox", { name: "Title" }).fill("Help");
  await page.getByRole("textbox", { name: "Description" }).fill("Accounts and stakes");

  const editor = page.getByRole("textbox", { name: "Text", exact: true });
  await editor.pressSequentially("## Stakes");
  await page.keyboard.press("Enter");
  await editor.pressSequentially("Read the ");
  await page.keyboard.press("Control+b");
  await editor.pressSequentially("code");
  await page.keyboard.press("Shift+Control+ArrowLeft");
  const linkButton = page.getByRole("toolbar").getByRole("button", { name: "Link" });
  await expect(linkButton).toBeEnabled();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("End");
  await expect(linkButton).toBeFocused();
  await page.keyboard.press("Enter");
  const link = page.getByRole("dialog");
  await link.getByLabel("Another site").check();
  await link.getByRole("textbox", { name: "Address" }).fill("https://github.com/Mkots");
  await link.getByRole("button", { name: "Save changes" }).press("Enter");
  await expect(link).toHaveCount(0);
  await expect(editor.getByRole("heading", { level: 2, name: "Stakes" })).toBeVisible();
  await expect(editor.getByRole("link", { name: "code" })).toBeVisible();

  await page.getByRole("button", { name: "Save", exact: true }).press("Enter");
  await expect(page.getByText("Based on version 1")).toBeVisible();
  const publication = page.getByRole("region", { name: "Publication" });
  await publication.getByRole("button", { name: "Create a preview" }).press("Enter");
  const preview = publication.getByRole("link", { name: /^Preview of version 1/ });
  await expect(preview).toHaveAttribute("href", new RegExp(`^${WEB}/preview/[\\w-]{43}$`));
  await expect(publication.getByText("Never published")).toBeVisible();
  expect(await findAccessibilityViolations(page, "section[aria-label=Publication]")).toEqual([]);

  await publication.getByRole("button", { name: "Publish" }).press("Enter");
  await expect(publication.getByRole("status")).toContainText("Version 1: accepted", {
    timeout: 15_000,
  });
  await page.context().close();
});

import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { CATALOG } from "@knit-arcade/browser/addresses";
import { expect, test } from "@playwright/test";

// [test:engineering-foundation/fr-008#1]
test.describe("The button in the component catalog", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`${CATALOG}/?story=button--default&mode=preview`);
  });

  test("works with the mouse", async ({ page }) => {
    await page.getByRole("button", { name: "Add a stitch" }).click();
    await expect(page.getByRole("status")).toHaveText("Stitches: 1");
  });

  test("works with the keyboard, and shows its focus", async ({ page }) => {
    const button = page.getByRole("button", { name: "Add a stitch" });
    await expect(button).toBeVisible();
    await expect(button).toHaveCSS("outline-style", "none");

    await page.keyboard.press("Tab");
    await expect(button).toBeFocused();
    await expect(button).toHaveCSS("outline-style", "solid");

    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    await expect(page.getByRole("status")).toHaveText("Stitches: 2");
  });

  test("has a sufficient contrast", async ({ page }) => {
    await expect(page.getByRole("button", { name: "Add a stitch" })).toBeVisible();
    expect(await findAccessibilityViolations(page)).toEqual([]);
  });
});

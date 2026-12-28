import { open, PARTS } from "@knit-arcade/browser/shell";
import { expect, type Page, test } from "@playwright/test";

const dialog = (page: Page) => page.getByRole("dialog", { name: "Unravel the scarf?" });

// [test:app-shell/fr-010#1]
test.describe("Escape closes a dialog without its action, and the focus returns", () => {
  test.beforeEach(async ({ page }) => {
    await open(page, PARTS);
    await page.getByRole("button", { name: "Open the dialog", exact: true }).click();
    await expect(dialog(page)).toBeVisible();
  });

  for (const [name, close] of [
    ["with Escape", (page: Page) => page.keyboard.press("Escape")],
    ["with its button", (page: Page) => page.getByRole("button", { name: "Keep it" }).click()],
  ] as const) {
    test(name, async ({ page }) => {
      await close(page);
      await expect(dialog(page)).toBeHidden();
      await expect(
        page.getByRole("button", { name: "Open the dialog", exact: true }),
      ).toBeFocused();
      await expect(page.getByText("Carried out: 0")).toBeVisible();
    });
  }

  test("at once, before the browser says that it was closed", async ({ page }) => {
    // The browser says it a moment later. Here it never does, so that this moment does not decide about the test.
    await page.evaluate(() =>
      globalThis.addEventListener("close", (event) => event.stopImmediatePropagation(), true),
    );
    const opener = page.getByRole("button", { name: "Open the dialog", exact: true });
    await page.keyboard.press("Escape");
    await expect(opener).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toBeVisible();
  });

  test("and its action only happens with the button for it", async ({ page }) => {
    await page.getByRole("button", { name: "Unravel it" }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(page.getByText("Carried out: 1")).toBeVisible();
  });

  test("and the focus stays inside while it is open", async ({ page }) => {
    for (let step = 0; step < 6; step += 1) {
      await page.keyboard.press("Tab");
      // The browser itself may have the focus in between, but never the page behind the dialog.
      const isOutside = await page.evaluate(() => {
        const focused = document.activeElement;
        return focused !== document.body && focused?.closest("dialog") === null;
      });
      expect(isOutside).toBe(false);
    }
  });
});

// [test:app-shell/fr-010-gone#1]
test("The element that opened a dialog is gone when the dialog closes", async ({ page }) => {
  await open(page, PARTS);
  const opener = page.getByRole("button", { name: "Open the dialog and disappear" });
  await opener.click();
  await expect(dialog(page)).toBeVisible();
  await expect(page.getByText("Open the dialog and disappear")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole("main")).toBeFocused();
});

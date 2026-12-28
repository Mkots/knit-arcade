import { open } from "@knit-arcade/browser/shell";
import { expect, type Page, test } from "@playwright/test";

/** Moves the focus until it is on this link. */
async function tabTo(page: Page, name: string): Promise<void> {
  const link = page.locator("main").getByRole("link", { name });
  for (let presses = 0; presses < 50; presses += 1) {
    await page.keyboard.press("Tab");
    if (await link.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error(`The keyboard does not reach ${name}`);
}

/** Every activation of a control on the way. */
async function countActivations(page: Page): Promise<() => number> {
  let count = 0;
  await page.exposeFunction("countActivation", () => {
    count += 1;
  });
  await page.addInitScript(
    'addEventListener("click", ({ target }) => target.closest("a, button") && countActivation(), true)',
  );
  return () => count;
}

// [test:game-catalog/sc-003#1]
test.describe("A guest starts a demo from the catalog with two activations", () => {
  test("with the keyboard alone", async ({ page }) => {
    const activations = await countActivations(page);
    await open(page, "/games");
    await tabTo(page, "Yarn Chase");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Yarn Chase");
    await tabTo(page, "Play the demo of Yarn Chase");
    await page.keyboard.press("Enter");
    await expect(page.locator("main").getByRole("status")).toHaveText("Connected");
    expect(activations()).toBe(2);
  });

  test("with a pointer", async ({ page }) => {
    const activations = await countActivations(page);
    await open(page, "/games");
    await page.getByRole("link", { name: "Yarn Chase" }).click();
    await page.getByRole("link", { name: "Play the demo of Yarn Chase" }).click();
    await expect(page.locator("main").getByRole("status")).toHaveText("Connected");
    expect(activations()).toBe(2);
  });
});

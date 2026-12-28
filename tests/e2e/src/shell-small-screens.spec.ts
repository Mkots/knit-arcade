import { menuButton, open, PAGES, PARTS, readOverflow } from "@knit-arcade/browser/shell";
import { expect, type Page, test } from "@playwright/test";

const SIZES = [
  { name: "at 320 pixels", width: 320, height: 568, text: "100%" },
  { name: "with text enlarged to 200 percent", width: 640, height: 720, text: "200%" },
] as const;

/** Visible controls with a target below 44 by 44 pixels, except for links in a running text. */
async function findSmallTargets(page: Page): Promise<string[]> {
  // While something moves, the browser rounds its size to a little less, such as 43.99999 pixels.
  await page.evaluate(async () => {
    const appearing = document
      .getAnimations()
      .filter(({ timeline }) => timeline instanceof DocumentTimeline)
      .filter(({ effect }) => effect?.getComputedTiming().iterations !== Infinity);
    await Promise.allSettled(appearing.map(({ finished }) => finished));
  });
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("a, button, input, select, textarea")]
      .filter((control) => control.checkVisibility() && control.closest("p") === null)
      // A radio button has the target of its label.
      .map((control) => control.closest("label") ?? control)
      .filter((target) => {
        // The link that jumps to the content only has a size with the focus.
        target.focus({ preventScroll: true });
        const { width, height } = target.getBoundingClientRect();
        return width < 44 || height < 44;
      })
      .map((target) => target.outerHTML.slice(0, 200)),
  );
}

/** Texts and controls that are cut off at a side of the window. */
async function findCutOff(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("main *, header *, nav *")]
      .filter((element) => element.checkVisibility())
      .filter((element) => {
        const { left, right } = element.getBoundingClientRect();
        return left < -0.5 || right > document.documentElement.clientWidth + 0.5;
      })
      .map((element) => element.outerHTML.slice(0, 200)),
  );
}

// [test:app-shell/fr-009#1]
test.describe("A page is complete at 320 pixels and with text enlarged to 200 percent", () => {
  for (const { name, width, height, text } of SIZES) {
    test(name, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const path of [...PAGES, "/games/yarn-chase", "/play/sandbox", "/nothing-here"]) {
        await open(page, path);
        await page.addStyleTag({ content: `html { font-size: ${text}; }` });
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        expect(await readOverflow(page), path).toBe(0);
        expect(await findCutOff(page), path).toEqual([]);
        expect(await findSmallTargets(page), path).toEqual([]);
      }
    });

    test(`${name}, also in the menu, a notice and a dialog`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, PARTS);
      await page.addStyleTag({ content: `html { font-size: ${text}; }` });
      await menuButton(page).click();
      await expect(page.getByRole("link", { name: "Rankings" })).toBeInViewport({ ratio: 1 });
      expect(await findCutOff(page)).toEqual([]);
      expect(await findSmallTargets(page)).toEqual([]);
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "Show a notice" }).click();
      await expect(page.getByRole("button", { name: "Close the notice" })).toBeVisible();
      expect(await findSmallTargets(page)).toEqual([]);

      await page.getByRole("button", { name: "Open the dialog", exact: true }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      const box = await dialog.boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
      expect(await readOverflow(page)).toBe(0);
    });
  }
});

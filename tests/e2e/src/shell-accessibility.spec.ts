import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { open, PARTS, showEverything } from "@knit-arcade/browser/shell";
import { expect, test } from "@playwright/test";

import { answer, content, failure } from "./sections.ts";

// [test:app-shell/sc-001#1]
test.describe("The shell has no violation of WCAG that an automated check finds", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    for (const path of ["/", "/settings", PARTS]) {
      test(`${path} in the ${colorScheme} theme`, async ({ page }) => {
        // The check needs the final colors, and not those of a movement.
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await answer(page, "first", failure(500, "yarn_tangled"));
        await answer(page, "second", content());
        await open(page, path);
        await showEverything(page);
        expect(await findAccessibilityViolations(page)).toEqual([]);
        if (path !== PARTS) return;

        await page.getByRole("button", { name: "Show five notices" }).click();
        await page.context().setOffline(true);
        await expect(page.getByText("The connection is lost.")).toBeVisible();
        expect(await findAccessibilityViolations(page)).toEqual([]);
        await page.getByRole("button", { name: "Open the dialog", exact: true }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        expect(await findAccessibilityViolations(page)).toEqual([]);
      });
    }
  }
});

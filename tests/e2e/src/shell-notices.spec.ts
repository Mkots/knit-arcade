import { navigation, open, PARTS } from "@knit-arcade/browser/shell";
import { expect, type Page, test } from "@playwright/test";

/** The region that assistive technology announces. */
const region = (page: Page) =>
  page.getByRole("status").filter({ has: page.getByRole("button", { name: "Close the notice" }) });
const notices = (page: Page) => page.getByText(/^Notice \d$/);

// [test:app-shell/fr-011#1]
test("A notice is announced, leaves the focus alone and stays until it is closed", async ({
  page,
}) => {
  await page.clock.install();
  await open(page, PARTS);
  // The region has to exist before its content, or nothing is announced.
  const regions = await page.getByRole("status").count();
  const show = page.getByRole("button", { name: "Show a notice" });
  await show.click();
  await expect(region(page)).toHaveText("Notice 1");
  await expect(region(page)).toHaveAttribute("aria-atomic", "false");
  expect(await page.getByRole("status").count()).toBe(regions);
  await expect(show).toBeFocused();
  await expect(show).toBeInViewport({ ratio: 1 });

  await page.clock.fastForward("01:00:00");
  await expect(notices(page)).toBeVisible();
  await page.getByRole("button", { name: "Close the notice" }).click();
  await expect(notices(page)).toHaveCount(0);

  await show.click();
  await navigation(page).getByRole("link", { name: "Games" }).click();
  await expect(page).toHaveURL("/games");
  await expect(notices(page)).toHaveCount(0);
});

// [test:app-shell/fr-011-waiting#1]
test("Five notices arrive at once", async ({ page }) => {
  await open(page, PARTS);
  await page.getByRole("button", { name: "Show five notices" }).click();
  await expect(notices(page)).toHaveText(["Notice 1", "Notice 2", "Notice 3"]);
  const close = page.getByRole("button", { name: "Close the notice" });
  await close.first().click();
  await expect(notices(page)).toHaveText(["Notice 2", "Notice 3", "Notice 4"]);
  await close.nth(1).click();
  await expect(notices(page)).toHaveText(["Notice 2", "Notice 4", "Notice 5"]);
  await close.first().click();
  await expect(notices(page)).toHaveText(["Notice 4", "Notice 5"]);
});

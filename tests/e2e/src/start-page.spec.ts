import { expect, test } from "@playwright/test";

import { findAccessibilityViolations } from "./accessibility.ts";
import { API } from "./addresses.ts";

// [test:engineering-foundation/fr-007#1]
test.describe("The start page", () => {
  test("tells that the platform is ready", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("status")).toHaveText("The workshop is open");
  });

  test("shows the brand without scripts", async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      ...(baseURL === undefined ? {} : { baseURL }),
    });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page).toHaveTitle("Knit Arcade");
    await expect(page.getByRole("heading", { name: "Knit Arcade" })).toBeVisible();
    await context.close();
  });
});

// [test:engineering-foundation/fr-007-unavailable#1]
test("The start page works without the backend", async ({ page }) => {
  await page.route(`${API}/**`, (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("The workshop is closed right now");
  await expect(page.getByRole("heading", { name: "Knit Arcade" })).toBeVisible();
});

// [test:engineering-foundation/fr-007-phone#1]
test("The start page fits on the narrowest phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await expect(page.getByRole("status")).toBeInViewport({ ratio: 1 });
  const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
  expect(scrollWidth).toBe(clientWidth);
});

// [test:engineering-foundation/sc-002#1]
test.describe("An accessibility check finds nothing", () => {
  test("on the start page", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("status")).toHaveText("The workshop is open");
    expect(await findAccessibilityViolations(page)).toEqual([]);
  });

  test("on the page of a game", async ({ page }) => {
    await page.goto("/play/sandbox");
    await expect(page.getByRole("status")).toHaveText("Connected");
    expect(await findAccessibilityViolations(page)).toEqual([]);
  });
});

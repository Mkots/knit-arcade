import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { API, WEB } from "@knit-arcade/browser/addresses";
import { expect, type Page, test } from "@playwright/test";

/** The frame of the page has regions for messages of its own. */
const status = (page: Page) => page.getByRole("main").getByRole("status");

// [test:engineering-foundation/fr-007#1]
test.describe("The start page", () => {
  test("tells that the platform is ready", async ({ page }) => {
    await page.goto("/");
    await expect(status(page)).toHaveText("The workshop is open");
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

test("No other page can embed the platform", async ({ request }) => {
  const responses = await Promise.all(["/", "/play/sandbox"].map((path) => request.get(path)));
  for (const response of responses) {
    expect(response.headers()["content-security-policy"]).toBe("frame-ancestors 'none'");
  }
});

// [test:engineering-foundation/fr-007-unavailable#1]
test.describe("The start page tells that the platform is not ready", () => {
  const open = "The workshop is open";
  const closed = "The workshop is closed right now";

  test("while the backend cannot be reached", async ({ page }) => {
    await page.route(`${API}/**`, (route) => route.abort());
    await page.goto("/");
    await expect(status(page)).toHaveText(closed);
    await expect(page.getByRole("heading", { name: "Knit Arcade" })).toBeVisible();
  });

  test("while the backend misses a store", async ({ page }) => {
    await page.route(`${API}/health/ready`, (route) =>
      route.fulfill({
        status: 503,
        headers: { "access-control-allow-origin": WEB },
        json: { status: "unavailable", dependencies: { database: "down", valkey: "up" } },
      }),
    );
    await page.goto("/");
    await expect(status(page)).toHaveText(closed);
  });

  test("after the backend went away, and when it is back", async ({ page }) => {
    await page.clock.install();
    await page.goto("/");
    await expect(status(page)).toHaveText(open);
    await page.route(`${API}/**`, (route) => route.abort());
    await page.clock.fastForward("00:16");
    await expect(status(page)).toHaveText(closed);
    await page.unroute(`${API}/**`);
    await page.clock.fastForward("00:16");
    await expect(status(page)).toHaveText(open);
  });
});

// [test:engineering-foundation/fr-007-phone#1]
test("The start page fits on the narrowest phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await expect(status(page)).toBeInViewport({ ratio: 1 });
  const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
  expect(scrollWidth).toBe(clientWidth);
});

// [test:engineering-foundation/sc-002#1]
test.describe("An accessibility check finds nothing", () => {
  test("on the start page", async ({ page }) => {
    await page.goto("/");
    await expect(status(page)).toHaveText("The workshop is open");
    expect(await findAccessibilityViolations(page)).toEqual([]);
  });

  test("on the page of a game", async ({ page }) => {
    await page.goto("/play/sandbox");
    await expect(status(page)).toHaveText("Connected");
    expect(await findAccessibilityViolations(page)).toEqual([]);
  });
});

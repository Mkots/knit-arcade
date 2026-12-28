import { TRACKER } from "@knit-arcade/browser/addresses";
import { navigation, open, PARTS } from "@knit-arcade/browser/shell";
import { expect, type Page, type Route, test } from "@playwright/test";

import { answer, content, failure, retry, section } from "./sections.ts";

/** Keeps a request until the test gives the answer. */
function hold() {
  const { promise, resolve } = Promise.withResolvers<void>();
  return {
    respond: async (route: Route) => {
      await promise;
      await content(7)(route);
    },
    release: resolve,
  };
}

/** Stops the clock, and opens the page while the first section waits for its answer. */
async function openWaiting(page: Page, respond: (route: Route) => Promise<void>): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await answer(page, "first", respond);
  await open(page, PARTS);
}

/** The answer is shown with the next tick of the clock, so this gives it a few milliseconds. */
async function expectContent(page: Page): Promise<void> {
  await expect(async () => {
    await page.clock.runFor(1);
    await expect(section(page, "first").getByText("7")).toBeVisible({ timeout: 100 });
  }).toPass({ timeout: 10_000 });
}

// [test:app-shell/fr-012#1]
test("A placeholder of about the later size appears after 200 milliseconds", async ({ page }) => {
  const { respond, release } = hold();
  await openWaiting(page, respond);
  const busy = section(page, "first").locator('[aria-busy="true"]');
  await page.clock.runFor(199);
  await expect(busy).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(busy).toBeVisible();
  await expect(busy).toContainText("Loading…");

  const readHeight = async () => (await section(page, "first").boundingBox())?.height ?? 0;
  const before = await readHeight();
  release();
  await expectContent(page);
  await expect(section(page, "first").locator("[aria-busy]")).toHaveCount(0);
  const after = await readHeight();
  expect(Math.abs(after - before)).toBeLessThan(0.35 * after);
});

// [test:app-shell/fr-012-fast#1]
test("A section answers after 150 milliseconds without a placeholder flashing up", async ({
  page,
}) => {
  const { respond, release } = hold();
  await openWaiting(page, respond);
  await page.evaluate(() => {
    Object.assign(window, { placeholders: 0 });
    new MutationObserver(() => {
      const count = document.querySelectorAll('[aria-busy="true"]').length;
      if (count > 0) Object.assign(window, { placeholders: count });
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  await page.clock.runFor(150);
  release();
  await expectContent(page);
  await page.clock.runFor(1000);
  expect(await page.evaluate("window.placeholders")).toBe(0);
});

// [test:app-shell/fr-012-limit#1]
test("A section gets no answer for 10 seconds", async ({ page }) => {
  const { respond, release } = hold();
  await openWaiting(page, respond);
  await page.clock.runFor(9900);
  await expect(section(page, "first").locator('[aria-busy="true"]')).toBeVisible();
  await expect(retry(page, "first")).toHaveCount(0);
  await page.clock.runFor(200);
  await expect(section(page, "first").locator("[aria-busy]")).toHaveCount(0);
  await expect(retry(page, "first")).toBeVisible();
  release();
});

// [test:app-shell/fr-012-empty#1]
test("A section without content says so and names a next step", async ({ page }) => {
  await answer(page, "first", content());
  await open(page, PARTS);
  await expect(section(page, "first")).toContainText("There is no scarf yet.");
  await section(page, "first").getByRole("link", { name: "Go to the lobby" }).click();
  await expect(page).toHaveURL("/");
});

// [test:app-shell/fr-013#1]
test("One section fails, and its button loads it again while all others work", async ({ page }) => {
  await answer(page, "first", failure(404, "not_found"));
  await open(page, PARTS);
  await expect(section(page, "first")).toContainText("This is not here any more.");
  await expect(section(page, "first")).not.toContainText("relation");
  await expect(section(page, "second")).toContainText("1,250");

  await answer(page, "first", content(7));
  await retry(page, "first").click();
  await expect(section(page, "first").getByText("7")).toBeVisible();
  await expect(retry(page, "first")).toHaveCount(0);
  await navigation(page).getByRole("link", { name: "Games" }).click();
  await expect(page).toHaveURL("/games");
});

const UNAVAILABLE = "The arcade cannot reach this part at the moment.";

// [test:app-shell/fr-013-unavailable#1]
test.describe("A service is unavailable, and the section says so", () => {
  for (const [name, respond] of [
    ["with its own answer", failure(503, "unavailable")],
    ["with the answer of a server before it", (route: Route) => route.fulfill({ status: 502 })],
    ["without an answer", (route: Route) => route.abort()],
  ] as const) {
    test(name, async ({ page }) => {
      await answer(page, "first", respond);
      await open(page, PARTS);
      await expect(section(page, "first")).toContainText(UNAVAILABLE);
      await expect(retry(page, "first")).toBeVisible();
    });
  }
});

// [test:app-shell/fr-013-closed#1]
test("The operator closed a part, and its section says so", async ({ page }) => {
  await answer(page, "first", failure(503, "part_closed"));
  await open(page, PARTS);
  await expect(section(page, "first")).toContainText("This part is closed for now.");
  await expect(section(page, "first")).not.toContainText(UNAVAILABLE);
  await expect(retry(page, "first")).toBeVisible();
});

// [test:app-shell/fr-013-unknown#1]
test("The backend answers with the unknown code yarn_tangled", async ({ page }) => {
  const reports: string[] = [];
  await page.route(`${TRACKER}/**`, async (route) => {
    reports.push(route.request().postData() ?? "");
    await route.fulfill({ json: {} });
  });
  await answer(page, "first", failure(500, "yarn_tangled"));
  await open(page, PARTS);
  await expect(section(page, "first")).toContainText("Something got tangled here.");
  await expect(section(page, "first")).toContainText("Number of the request: request-7");
  await expect(page.locator("body")).not.toContainText(/yarn_tangled|relation/);
  await expect.poll(() => reports.filter((body) => body.includes("yarn_tangled"))).toHaveLength(1);

  // The same gap in the texts is reported once.
  await retry(page, "first").click();
  await expect(retry(page, "first")).toBeVisible();
  expect(reports.filter((body) => body.includes("yarn_tangled"))).toHaveLength(1);
});

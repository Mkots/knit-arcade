import { randomInt } from "node:crypto";

import { expect, type Page, test } from "@playwright/test";

import { calm, disturb } from "./api-proxy.ts";
import { openDatabase } from "./past-sessions.ts";
import { navigation, open } from "./shell.ts";

type Counts = Readonly<Record<string, number>>;

/** How often each measure was counted so far for a type of page on the device of the test. */
async function readCounts(pageType: string): Promise<Counts> {
  await using database = await openDatabase();
  const rows = await database
    .selectFrom("platform.web_vital_count")
    .select(({ fn }) => ["metric", fn.sum("count").as("count")])
    .where("page_type", "=", pageType)
    .where("device", "=", test.info().project.name)
    .groupBy("metric")
    .execute();
  return Object.fromEntries(rows.map(({ metric, count }) => [metric, Number(count)]));
}

const add = (counts: Counts, ...metrics: string[]): Counts => ({
  ...counts,
  ...Object.fromEntries(metrics.map((metric) => [metric, (counts[metric] ?? 0) + 1])),
});

/** Opens a page, and waits until it is measured. */
async function openMeasured(page: Page, path: string): Promise<void> {
  const loaded = page.waitForResponse(/\/collect-visit-[^/]*\.js$/);
  await open(page, path);
  const script = (await loaded).url();
  // Resolves after the import of the application, which asked first.
  await page.evaluate((url) => import(url).then(() => undefined), script);
  await passFrames(page);
}

/** The browser hands over what it noticed with its next frames. */
async function passFrames(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let frame = 0; frame < 3; frame += 1) {
      // oxlint-disable-next-line no-await-in-loop -- one frame after the other
      await new Promise((resolve) => {
        requestAnimationFrame(() => setTimeout(resolve));
      });
    }
  });
}

/** Clicks on something that does nothing. That is an interaction as well. */
async function interact(page: Page): Promise<void> {
  await page.getByRole("heading", { level: 1 }).click();
  await passFrames(page);
}

/** The visitor looks at another tab, or comes back. The browser of the tests shows every tab, so it only says so. */
async function setVisibility(page: Page, state: "hidden" | "visible"): Promise<void> {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
  }, state);
}

/** The messages that leave the page while it stays open. */
function recordMessages(page: Page): string[] {
  const messages: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/v1/web-vitals")) messages.push(request.method());
  });
  return messages;
}

test.beforeEach(async ({ context }) => {
  // An address of its own, because all other tests share the limit of one.
  const address = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;
  await context.setExtraHTTPHeaders({ "x-forwarded-for": address });
});
test.afterEach(calm);

// [test:platform-quality/fr-014#1]
test("A visit is measured, and its values are counted once", async ({ page }) => {
  const messages = recordMessages(page);
  const before = await readCounts("tournament");
  await openMeasured(page, "/tournaments");
  await interact(page);
  // Another page without a new document still belongs to this visit.
  await navigation(page).getByRole("link", { name: "Games" }).click();
  await expect(page).toHaveURL(/\/games$/);

  await setVisibility(page, "hidden");
  const counted = add(before, "lcp", "inp", "cls");
  await expect.poll(() => readCounts("tournament")).toEqual(counted);
  await setVisibility(page, "visible");
  await setVisibility(page, "hidden");
  await page.goto("about:blank");
  expect(messages).toHaveLength(1);
  expect(await readCounts("tournament")).toEqual(counted);
});

// [test:platform-quality/fr-014-partial#1]
test("A visitor leaves before any interaction, and the other values are counted", async ({
  page,
}) => {
  const before = await readCounts("lobby");
  await openMeasured(page, "/");
  await page.goto("about:blank");
  await expect.poll(() => readCounts("lobby")).toEqual(add(before, "lcp", "cls"));
});

// [test:platform-quality/fr-014-failure#1]
test("The collection answers with an error, and the page works as before", async ({ page }) => {
  const failures: string[] = [];
  page.on("pageerror", ({ message }) => failures.push(message));
  const messages = recordMessages(page);
  const before = await readCounts("game");
  await disturb("/v1/web-vitals", "fail");
  await openMeasured(page, "/games");
  await interact(page);
  const content = await page.getByRole("main").innerText();
  const answered = page.waitForResponse("**/api/v1/web-vitals");
  await setVisibility(page, "hidden");
  expect((await answered).status()).toBe(503);

  await calm();
  await setVisibility(page, "visible");
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  expect(await page.getByRole("main").innerText()).toBe(content);
  await navigation(page).getByRole("link", { name: "Lobby" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(messages).toHaveLength(1);
  expect(await readCounts("game")).toEqual(before);
  expect(failures).toEqual([]);
});

test("A page works without the script that measures it", async ({ page }) => {
  const failures: string[] = [];
  page.on("pageerror", ({ message }) => failures.push(message));
  const refused = page.waitForEvent("requestfailed");
  await page.route(/\/collect-visit-/, (route) => route.abort());
  await open(page, "/games");
  await refused;
  await navigation(page).getByRole("link", { name: "Lobby" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(failures).toEqual([]);
});

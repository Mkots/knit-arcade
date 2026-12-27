import { readFile } from "node:fs/promises";

import { boundsOf, seasonAfter, seasonBefore, seasonOf } from "@knit-arcade/api/seasons";
import { createDatabase, type Database } from "@knit-arcade/database";
import type { Locator, Page, Route } from "@playwright/test";

import { findAccessibilityViolations } from "./accessibility.ts";
import { DATABASE_FILE, OWN_WEB, WEB } from "./addresses.ts";
import { answerSite } from "./content.ts";
import { startOwnWeb } from "./own-web.ts";
import { expect, registerPlayer, test } from "./player.ts";
import { open, readOverflow } from "./shell.ts";

const RESULTS = "**/api/v1/season/results?*";
const running = seasonOf(new Date());
const last = seasonBefore(running);

let database: Database;
test.beforeAll(async () => {
  database = createDatabase({ url: await readFile(DATABASE_FILE, "utf8"), onError: () => {} });
});
test.afterAll(() => database.destroy());
// The platform of the suite began with the running season.
test.afterEach(async () => {
  await database.deleteFrom("platform.season_result").execute();
  await database.deleteFrom("platform.season_definition").execute();
  await database.deleteFrom("platform.season").where("id", "<", running).execute();
});

const nameOf = (seasonId: string): string =>
  new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    boundsOf(seasonId).startsAt,
  );
const runningPart = (page: Page): Locator =>
  page.getByRole("region", { name: "The running season" });
const pastPart = (page: Page): Locator => page.getByRole("region", { name: "Your past seasons" });

interface PastSeason {
  readonly seasonId: string;
  /** Without it, the season is still being closed. */
  readonly result?: { readonly level: number; readonly xp: number; readonly place: number | null };
}

/** Registers a player who took part in these seasons. The closing itself is no part of this page. */
async function playSeasons(page: Page, seasons: readonly PastSeason[]): Promise<void> {
  const email = await registerPlayer(page);
  const { id } = await database
    .selectFrom("platform.account")
    .select("id")
    .where("email", "=", email)
    .executeTakeFirstOrThrow();
  for (const { seasonId, result } of seasons) {
    const { startsAt, endsAt } = boundsOf(seasonId);
    // oxlint-disable-next-line no-await-in-loop -- a season is final after its results
    await database
      .insertInto("platform.season")
      .values({ id: seasonId, starts_at: startsAt, ends_at: endsAt })
      .execute();
    if (result === undefined) continue;
    // oxlint-disable-next-line no-await-in-loop
    await database
      .insertInto("platform.season_result")
      .values({ season_id: seasonId, account_id: id, ...result })
      .execute();
    // oxlint-disable-next-line no-await-in-loop
    await database
      .updateTable("platform.season")
      .set({ finalized_at: endsAt })
      .where("id", "=", seasonId)
      .execute();
  }
}

async function defineRunning(): Promise<void> {
  await database
    .insertInto("platform.season_definition")
    .values({
      season_id: running,
      document_id: crypto.randomUUID(),
      version: 1,
      name: JSON.stringify({ en: "Frost and Fibre" }),
      description: JSON.stringify({ en: "The coldest month of the workshop." }),
      theme: "winter",
      accepted_at: new Date(),
    })
    .execute();
}

/** Minutes until the end of the running season, as a text such as `4 days 19 hr 38 min` says it. */
function readMinutes(text: string): number {
  const read = (unit: string) => Number(new RegExp(`(\\d+)\\s${unit}`).exec(text)?.[1] ?? 0);
  return (read("day") * 24 + read("hr")) * 60 + read("min");
}

// [test:seasons/fr-018#1]
test("Guest sees name, end, time left, and what starts again and what stays", async ({ page }) => {
  await open(page, "/season");
  const part = runningPart(page);
  await expect(part).toContainText(nameOf(running));

  await defineRunning();
  await page.reload();
  await expect(part).toContainText("Frost and Fibre");
  await expect(part).toContainText("The coldest month of the workshop.");
  await expect(part.locator("[data-season=winter]")).toBeVisible();

  const { endsAt } = boundsOf(running);
  const end = part.locator("time");
  await expect(end).toHaveAttribute("datetime", endsAt.toISOString());
  await expect(end).toHaveText(/12:00\sAM UTC\)$/);
  await expect(part).toContainText("midnight UTC");
  const left = part.locator("dd").first();
  await expect(async () => {
    const shown = readMinutes((await left.textContent()) ?? "");
    expect(shown).toBe(Math.ceil((endsAt.getTime() - Date.now()) / 60_000));
  }).toPass();

  const restarts = part.getByRole("list", { name: "What starts again" }).getByRole("listitem");
  await expect(restarts).toHaveText([/level/, /XP/, /ranking/]);
  const stays = part.getByRole("list", { name: "What stays" }).getByRole("listitem");
  await expect(stays).toHaveText([
    /beads and stitches/,
    /items.*wear/,
    /permanent achievements.*unlocked/,
    /saved games, statistics and history/,
    /boosters.*own end/,
  ]);
  expect(await findAccessibilityViolations(page)).toEqual([]);
});

test.describe("Without scripts", () => {
  test.use({ javaScriptEnabled: false });

  // [test:seasons/fr-021#1]
  test("Page has title, description and canonical address of the running season before any script", async ({
    page,
  }) => {
    const readDescription = () => page.locator('meta[name="description"]').getAttribute("content");
    const response = await page.goto("/season?utm_source=friend");
    expect(response?.headers()["cache-control"]).toMatch(/^public, max-age=\d+$/);
    expect(response?.headers()["x-robots-tag"]).toBeUndefined();
    await expect(page).toHaveTitle(`${nameOf(running)} – Knit Arcade`);
    const lastDay = new Date(boundsOf(running).endsAt.getTime() - 1);
    const day = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });
    expect(await readDescription()).toContain(day.format(lastDay));
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${WEB}/season`);

    await defineRunning();
    await page.goto("/season?utm_source=enemy");
    await expect(page).toHaveTitle("Frost and Fibre – Knit Arcade");
  });

  test("The page has the running season, because the server renders it", async ({ page }) => {
    await page.goto("/season");
    await expect(runningPart(page)).toContainText(nameOf(running));
    await expect(runningPart(page).locator("time")).toHaveText(/UTC$/);
  });
});

/** An answer of the platform for a clock that the test sets. */
const describeSeason = (seasonId: string, now: number) => {
  const { startsAt, endsAt } = boundsOf(seasonId);
  return {
    now: new Date(now).toISOString(),
    season: {
      id: seasonId,
      name: null,
      description: null,
      theme: "classic",
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
    },
    previous: null,
  };
};

test("The page asks for the next season when this one is over", async ({ page }) => {
  const next = seasonAfter(running);
  const end = boundsOf(running).endsAt.getTime();
  let answers = 0;
  await page.route("**/api/v1/season?*", async (route) => {
    answers += 1;
    await route.fulfill({
      json: answers === 1 ? describeSeason(running, end - 2000) : describeSeason(next, end + 50),
    });
  });
  await open(page, "/season");
  await expect(runningPart(page)).toContainText("1 min");
  await expect(runningPart(page)).toContainText(nameOf(next));
  expect(answers).toBe(2);
});

// [test:seasons/fr-021-copy#1]
test("Page from a copy that is 40 seconds old", async ({ page }) => {
  const end = boundsOf(running).endsAt.getTime();
  // The server rendered the page 150 seconds before the end, and the browser starts it 40 seconds later.
  await using _ = await startOwnWeb({
    "/v1/site": answerSite(),
    "/v1/season": describeSeason(running, end - 150_000),
  });
  const release = Promise.withResolvers<void>();
  await page.route("**/api/v1/season?*", async (route) => {
    await release.promise;
    await route.fulfill({ json: describeSeason(running, end - 110_000) });
  });
  const response = await page.goto(`${OWN_WEB}/season`);
  expect(response?.headers()["cache-control"]).toBe("public, max-age=60");
  await expect(runningPart(page)).toContainText("3 min");
  release.resolve();
  await expect(runningPart(page)).toContainText("2 min", { timeout: 5000 });
});

// [test:seasons/fr-021-failure#1]
test("Running season cannot be read", async ({ page }) => {
  await using web = await startOwnWeb({ "/v1/site": answerSite() });
  const response = await page.goto(`${OWN_WEB}/season`);
  expect(response?.status()).toBe(503);
  expect(response?.headers()["cache-control"]).toBe("private, no-store");
  expect(response?.headers()["x-robots-tag"]).toBe("noindex");
  await expect(page.locator("main")).toContainText("cannot say what the running season is");

  web.answer({ "/v1/site": answerSite(), "/v1/season": describeSeason(running, Date.now()) });
  await page.getByRole("link", { name: "Try again" }).click();
  await expect(runningPart(page)).toContainText(nameOf(running));
});

// [test:seasons/fr-018-loading#1]
test("Page shows placeholders while it waits", async ({ page }) => {
  const release = Promise.withResolvers<void>();
  await page.route("**/api/v1/season?*", async (route) => {
    await release.promise;
    await route.continue();
  });
  // This view has not asked for the season yet.
  await open(page, "/rankings?game=yarn-chase");
  await page.getByRole("link", { name: "About the running season" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Season" })).toBeVisible();
  await expect(runningPart(page)).toContainText("Loading…");
  await expect(runningPart(page).locator("[aria-busy=true]")).toBeVisible();
  release.resolve();
  await expect(runningPart(page)).toContainText(nameOf(running));
  await expect(runningPart(page)).not.toContainText("Loading…");
});

/** Presses Tab until this control has the focus. */
async function tabTo(page: Page, control: Locator): Promise<void> {
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(control).toBeFocused({ timeout: 100 });
  }).toPass({ intervals: [0] });
}

// [test:seasons/fr-018-keyboard#1]
test("Page works with the keyboard alone", async ({ page }) => {
  await open(page, "/season");
  await tabTo(page, pastPart(page).getByRole("link", { name: "Sign in" }));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/sign-in?to=%2Fseason");

  const seasonIds = [last];
  while (seasonIds.length < 14) seasonIds.push(seasonBefore(seasonIds.at(-1) ?? last));
  await playSeasons(
    page,
    seasonIds.map((seasonId) => ({ seasonId, result: { level: 2, xp: 100, place: 1 } })),
  );
  await open(page, "/season");
  const names = pastPart(page).getByRole("heading", { level: 3 });
  await expect(names).toHaveText(seasonIds.slice(0, 12).map(nameOf));
  const older = page.getByRole("button", { name: "Older seasons" });
  await tabTo(page, older);
  await page.keyboard.press("Enter");
  await expect(names).toHaveText(seasonIds.slice(12).map(nameOf));
  await expect(older).toBeFocused();
  await expect(older).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "Newer seasons" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(names).toHaveText(seasonIds.slice(0, 12).map(nameOf));
});

// [test:seasons/fr-018-phone#1]
test("Page fits a phone and a width of 320 pixels", async ({ page }) => {
  await defineRunning();
  await playSeasons(page, [
    { seasonId: last, result: { level: 60, xp: 1_234_567, place: 10_000 } },
  ]);
  for (const size of [page.viewportSize(), { width: 320, height: 568 }]) {
    // oxlint-disable-next-line no-await-in-loop -- one page has one size at a time
    if (size !== null) await page.setViewportSize(size);
    await open(page, "/season");
    await expect(pastPart(page)).toContainText("1,234,567");
    expect(await readOverflow(page)).toBe(0);
    expect(await findAccessibilityViolations(page)).toEqual([]);
  }
});

// [test:seasons/fr-019#1]
test("Player sees two past seasons with level, XP, place and multiplier", async ({ page }) => {
  await playSeasons(page, [
    { seasonId: seasonBefore(last), result: { level: 60, xp: 98_000, place: null } },
    { seasonId: last, result: { level: 21, xp: 13_600, place: 14 } },
  ]);
  await open(page, "/season");
  const entries = pastPart(page).getByRole("article");
  await expect(entries).toHaveCount(2);
  await expect(entries.first().getByRole("heading")).toHaveText(nameOf(last));
  await expect(entries.first().locator("dd")).toHaveText(["21", "13,600", "14", "× 1.2"]);
  await expect(entries.last().getByRole("heading")).toHaveText(nameOf(seasonBefore(last)));
  await expect(entries.last().locator("dd")).toHaveText(["60", "98,000", "No place", "× 1.5"]);
  expect(await findAccessibilityViolations(page)).toEqual([]);
});

// [test:seasons/fr-019-empty#1]
test("Player without a past season, or while the last one is counted, is told so", async ({
  page,
}) => {
  await registerPlayer(page);
  await open(page, "/season");
  await expect(pastPart(page)).toContainText("You have no past season yet.");

  const { startsAt, endsAt } = boundsOf(last);
  await database
    .insertInto("platform.season")
    .values({ id: last, starts_at: startsAt, ends_at: endsAt })
    .execute();
  await page.reload();
  await expect(pastPart(page)).toContainText(
    `${nameOf(last)} is over, and its results are still being counted.`,
  );
});

const fail = (route: Route) =>
  route.fulfill({
    status: 503,
    json: { error: { code: "unavailable", message: "…", requestId: "request-7" } },
  });

// [test:seasons/fr-019-failure#1]
test("Failed list offers a repeat, and the running season stays", async ({ page }) => {
  await playSeasons(page, [{ seasonId: last, result: { level: 3, xp: 200, place: 2 } }]);
  await page.route(RESULTS, fail);
  await open(page, "/season");
  const past = pastPart(page);
  await expect(past).toContainText("The arcade cannot reach this part at the moment.");
  await expect(runningPart(page)).toContainText(nameOf(running));
  await expect(runningPart(page).getByRole("button", { name: "Try again" })).toHaveCount(0);

  await page.unroute(RESULTS, fail);
  await past.getByRole("button", { name: "Try again" }).click();
  await expect(past.getByRole("article")).toHaveCount(1);
  await expect(past).toContainText(nameOf(last));
});

test("Nobody asks for the past seasons of a guest", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await open(page, "/season");
  await expect(pastPart(page)).toContainText("Sign in to see what you reached");
  await expect(runningPart(page)).toContainText(nameOf(running));
  expect(requests.filter((url) => url.includes("/season/results"))).toEqual([]);
});

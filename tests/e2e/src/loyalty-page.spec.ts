import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { boundsOf, seasonBefore, seasonOf } from "@knit-arcade/api/seasons";
import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { DATABASE_FILE } from "@knit-arcade/browser/addresses";
import { calm, disturb } from "@knit-arcade/browser/api-proxy";
import { changeWallet, describeStitches, giveBooster } from "@knit-arcade/browser/ledger";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { open, readOverflow, showEverything, tabTo } from "@knit-arcade/browser/shell";
import type { LoyaltyCause } from "@knit-arcade/contracts";
import { createDatabase, type Database } from "@knit-arcade/database";
import type { Locator, Page } from "@playwright/test";

import { playSeasons, removePastSeasons } from "./past-seasons.ts";

const running = seasonOf(new Date());
const last = seasonBefore(running);
const { startsAt } = boundsOf(running);

let database: Database;
test.beforeAll(async () => {
  database = createDatabase({ url: await readFile(DATABASE_FILE, "utf8"), onError: () => {} });
});
test.afterAll(() => database.destroy());
test.afterEach(async () => {
  await calm();
  await removePastSeasons(database);
});

const nameOf = (seasonId: string): string =>
  new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    boundsOf(seasonId).startsAt,
  );
const part = (page: Page, name: string): Locator => page.getByRole("region", { name });
const overview = (page: Page): Locator => part(page, "What counts now");
const forecast = (page: Page): Locator => part(page, "Next season");
const list = (page: Page): Locator => part(page, "Your stitches one by one");
const rules = (page: Page): Locator => part(page, "How it works");
const grants = (page: Page): Locator => list(page).getByRole("listitem");
/** The value below a name of the overview, with the reason that may follow. */
const fact = (page: Page, name: string): Locator =>
  overview(page).locator("dl > div").filter({ hasText: name });

interface Grant {
  readonly cause?: LoyaltyCause;
  readonly base?: number;
  readonly multiplier?: number;
  readonly booster?: number;
  readonly amount?: number;
  readonly provisional?: boolean;
  readonly correction?: { readonly multiplier: number; readonly amount: number };
}

/** Stores what loyalty would have granted, the oldest first. How it is calculated is no part of this page. */
async function storeGrants(email: string, stored: readonly Grant[]): Promise<void> {
  const { id: accountId } = await database
    .selectFrom("platform.account")
    .select("id")
    .where("email", "=", email)
    .executeTakeFirstOrThrow();
  await database
    .insertInto("platform.loyalty_grant")
    .values(
      stored.map((grant, index) => ({
        // Ids rise with the order of the grants.
        id: `019b0000-0000-7000-8000-${String(index).padStart(4, "0")}${randomUUID().slice(-8)}`,
        account_id: accountId,
        cause: grant.cause ?? "session",
        cause_id: randomUUID(),
        reference_id: randomUUID(),
        season_id: running,
        decided_at: startsAt,
        base: grant.base ?? 50,
        multiplier: grant.multiplier ?? 1000,
        booster: grant.booster ?? 1000,
        amount: grant.amount ?? 50,
        provisional: grant.provisional ?? false,
        final_multiplier: grant.correction?.multiplier ?? null,
        correction: grant.correction?.amount ?? null,
        created_at: startsAt,
      })),
    )
    .execute();
}

// [test:loyalty/fr-012#1]
test("Player sees balance, multiplier with its reason, booster and active day", async ({
  page,
}) => {
  const email = await registerPlayer(page);
  await playSeasons(database, email, [
    { seasonId: last, result: { level: 21, xp: 9000, place: null } },
  ]);
  await changeWallet(email, (wallet, tx, accountId) =>
    wallet.post(tx, describeStitches(accountId, 1234)),
  );
  await open(page, "/wallet");
  await page.getByRole("link", { name: "How you earn stitches" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Loyalty" })).toBeVisible();

  await expect(fact(page, "Your stitches")).toContainText("1,234 stitches");
  const multiplier = fact(page, "Season multiplier");
  await expect(multiplier).toContainText("× 1.2");
  await expect(multiplier).toContainText(`For ${nameOf(running)}, because you reached level 21`);
  await expect(multiplier).not.toContainText("added later");
  await expect(fact(page, "Stitch booster")).toContainText("Not active");
  await expect(fact(page, "Active day")).toContainText("Finish a paid game today");

  await giveBooster(email, "loyalty", 3_600_000);
  await storeGrants(email, [{ cause: "active_day" }]);
  await database
    .updateTable("platform.loyalty_grant")
    .set({ cause_id: new Date().toISOString().slice(0, 10) })
    .where("cause", "=", "active_day")
    .execute();
  await page.reload();
  const booster = fact(page, "Stitch booster");
  await expect(booster).toContainText("× 1.5 for what you spend, until");
  const end = Date.parse((await booster.locator("time").getAttribute("datetime")) ?? "");
  expect(Math.abs(end - Date.now() - 3_600_000)).toBeLessThan(60_000);
  await expect(fact(page, "Active day")).toContainText("You already have the stitches for today.");
});

test("While the last season is still being closed, the page says that the difference follows", async ({
  page,
}) => {
  await playSeasons(database, await registerPlayer(page), [{ seasonId: last }]);
  await open(page, "/loyalty");
  const multiplier = fact(page, "Season multiplier");
  await expect(multiplier).toContainText("× 1");
  await expect(multiplier).toContainText("the difference is added later");
});

// [test:loyalty/fr-013#1]
test("Player sees the forecast for the present level", async ({ page }) => {
  await registerPlayer(page);
  let level = 21;
  await page.route("**/api/v1/loyalty", async (route) => {
    const response = await route.fetch();
    const answer: object = await response.json();
    const permille = level === 60 ? 1500 : 1200;
    await route.fulfill({
      response,
      json: {
        ...answer,
        forecast: { status: "available", level, permille, largest: level === 60 },
      },
    });
  });
  await open(page, "/loyalty");
  await expect(forecast(page)).toContainText(
    "With your present level 21, your season multiplier would be × 1.2 in the next season.",
  );
  await expect(forecast(page)).toContainText("This is how it stands now. It can still rise");
  await expect(forecast(page)).not.toContainText("largest");

  level = 60;
  await page.reload();
  await expect(forecast(page)).toContainText("× 1.5 in the next season");
  await expect(forecast(page)).toContainText("This is the largest multiplier there is.");
  await expect(forecast(page)).not.toContainText("can still rise");
});

test("Player sees each grant with its calculation, and more on demand", async ({ page }) => {
  const email = await registerPlayer(page);
  await storeGrants(email, [
    ...Array.from({ length: 18 }, () => ({})),
    { cause: "tournament_entry", base: 100, multiplier: 1200, amount: 120 },
    { cause: "active_day", base: 50, multiplier: 1100, amount: 55 },
    { base: 75, multiplier: 1100, booster: 1500, amount: 123 },
  ]);
  await open(page, "/loyalty");
  await expect(grants(page)).toHaveCount(20);
  for (const [index, [title, calculation]] of [
    [
      "Paid game",
      "Spent: 75 beads, season multiplier × 1.1, booster × 1.5, result: 123 stitches",
    ] as const,
    [
      "Active day",
      "For the day: 50 stitches, season multiplier × 1.1, result: 55 stitches",
    ] as const,
    [
      "Tournament entry",
      "Entry: 100 beads, season multiplier × 1.2, result: 120 stitches",
    ] as const,
  ].entries()) {
    const grant = grants(page).nth(index);
    await expect(grant.getByRole("heading")).toHaveText(title);
    await expect(grant).toContainText(calculation);
    await expect(grant.locator("time")).toHaveAttribute("datetime", startsAt.toISOString());
  }
  await expect(grants(page).nth(0).getByRole("link")).toHaveAttribute("href", /^\/sessions\//);
  await expect(grants(page).nth(2).getByRole("link")).toHaveCount(0);
  await list(page).getByRole("button", { name: "Show more" }).click();
  await expect(grants(page)).toHaveCount(21);
});

// [test:loyalty/fr-015#1]
test("Player reads what earns stitches and where to use them", async ({ page }) => {
  await registerPlayer(page);
  // The rules do not depend on any answer.
  await disturb("/v1/loyalty", "fail");
  await open(page, "/loyalty");
  for (const text of [
    "1 stitch for each bead that you spend on a paid game",
    "50 stitches for each day in UTC",
    "1 stitch for each bead of a tournament entry",
    "Demo games, games whose beads were returned, and cancelled tournaments earn no stitches.",
    "Stitches do not expire, and they have no money value.",
  ]) {
    await expect(rules(page)).toContainText(text);
  }
  for (const [name, target] of [
    ["The shop", "/shop"],
    ["The exchange in your wallet", "/wallet"],
    ["Missed days of the calendar", "/rewards"],
  ] as const) {
    await rules(page).getByRole("link", { name }).click();
    await expect(page).toHaveURL(target);
    await page.goBack();
  }
});

// [test:loyalty/fr-016#1]
test("Failed list offers a repeat, and the overview stays", async ({ page }) => {
  const email = await registerPlayer(page);
  await storeGrants(email, [{}]);
  await disturb("/v1/loyalty/grants", "fail");
  await open(page, "/loyalty");
  const retry = list(page).getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await expect(fact(page, "Season multiplier")).toContainText("× 1");
  await expect(forecast(page)).toContainText("With your present level");

  await calm();
  await retry.click();
  await expect(grants(page)).toHaveCount(1);
});

test("A forecast or a booster that cannot be read costs only its own section", async ({ page }) => {
  await registerPlayer(page);
  let isBroken = true;
  await page.route("**/api/v1/loyalty", async (route) => {
    const response = await route.fetch();
    const answer: object = await response.json();
    const json = isBroken ? { ...answer, forecast: { status: "unavailable" } } : answer;
    await route.fulfill({ response, json });
  });
  await disturb("/v1/boosters", "fail");
  await open(page, "/loyalty");
  const retries = [overview(page), forecast(page)].map((section) =>
    section.getByRole("button", { name: "Try again" }),
  );
  for (const retry of retries) await expect(retry).toBeVisible();
  await expect(list(page)).toContainText("You have no stitches from playing yet.");

  isBroken = false;
  await calm();
  for (const retry of retries) await retry.click();
  await expect(fact(page, "Stitch booster")).toContainText("Not active");
  await expect(forecast(page)).toContainText("With your present level");
});

// [test:loyalty/fr-016-empty#1]
test("Player without a grant is led to the games", async ({ page }) => {
  await registerPlayer(page);
  await open(page, "/loyalty");
  await expect(list(page)).toContainText("Finish a paid game, and the first ones appear here.");
  await expect(list(page).getByRole("list")).toHaveCount(0);
  await list(page).getByRole("link", { name: "Go to the games" }).click();
  await expect(page).toHaveURL("/games");
});

// [test:loyalty/fr-016-loading#1]
test("Sections show placeholders while they wait", async ({ page }) => {
  await registerPlayer(page);
  const release = Promise.withResolvers<void>();
  await page.route(/\/api\/v1\/loyalty/, async (route) => {
    await release.promise;
    await route.continue();
  });
  await open(page, "/loyalty");
  for (const section of [overview(page), forecast(page), list(page)]) {
    await expect(section).toContainText("Loading…");
    await expect(section.locator("[aria-busy=true]")).toBeVisible();
  }
  release.resolve();
  await expect(fact(page, "Season multiplier")).toContainText("× 1");
  for (const section of [overview(page), forecast(page), list(page)]) {
    await expect(section).not.toContainText("Loading…");
  }
});

const PROVISIONAL: readonly Grant[] = [
  ...Array.from({ length: 19 }, () => ({})),
  { base: 75, booster: 1500, amount: 112, correction: { multiplier: 1100, amount: 11 } },
  { base: 75, booster: 1500, amount: 112, provisional: true },
];

// [test:loyalty/fr-018#1]
test("Page works with the keyboard alone, and a provisional grant is named in words", async ({
  page,
}) => {
  const email = await registerPlayer(page);
  await storeGrants(email, PROVISIONAL);
  await disturb("/v1/loyalty/grants", "fail");
  await open(page, "/loyalty");
  await tabTo(page, list(page).getByRole("button", { name: "Try again" }));
  await calm();
  await page.keyboard.press("Enter");

  await expect(grants(page).nth(0).getByRole("heading")).toHaveText(/Provisional/);
  await expect(grants(page).nth(0)).toContainText("the difference is added here");
  await expect(grants(page).nth(1)).not.toContainText("Provisional");
  await expect(grants(page).nth(1)).toContainText(
    "Later, your season multiplier became × 1.1: 11 stitches more, 123 stitches in total.",
  );
  await showEverything(page);
  expect(await findAccessibilityViolations(page)).toEqual([]);

  await tabTo(page, list(page).getByRole("button", { name: "Show more" }));
  await page.keyboard.press("Enter");
  await expect(grants(page)).toHaveCount(21);
  await expect(grants(page).nth(20)).toBeFocused();
  await tabTo(page, rules(page).getByRole("link", { name: "The shop" }));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/shop");
});

// [test:loyalty/fr-018-phone#1]
test("Page fits a phone and a width of 320 pixels", async ({ page }) => {
  const email = await registerPlayer(page);
  await playSeasons(database, email, [
    { seasonId: last, result: { level: 21, xp: 9000, place: null } },
  ]);
  await storeGrants(email, PROVISIONAL);
  await giveBooster(email, "loyalty", 3_600_000);
  await open(page, "/loyalty");
  await expect(grants(page)).toHaveCount(20);
  await expect(fact(page, "Season multiplier")).toContainText("× 1.2");
  expect(await readOverflow(page)).toBe(0);
  await page.setViewportSize({ width: 320, height: 568 });
  expect(await readOverflow(page)).toBe(0);
  await expect(list(page).getByRole("button", { name: "Show more" })).toBeVisible();
  await showEverything(page);
  expect(await findAccessibilityViolations(page)).toEqual([]);
});

test("A guest is asked to sign in", async ({ page }) => {
  await page.goto("/loyalty");
  await expect(page).toHaveURL("/sign-in?to=%2Floyalty");
});

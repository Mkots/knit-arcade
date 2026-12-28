import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { WEB } from "@knit-arcade/browser/addresses";
import { calm, disturb } from "@knit-arcade/browser/api-proxy";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { open, readOverflow, showEverything } from "@knit-arcade/browser/shell";
import type { Locator, Page } from "@playwright/test";
import { z } from "zod";

import {
  addRival,
  changePrice,
  closeAccount,
  forgetTournaments,
  openAttempt,
  storeSessionsForEntry,
  storeTournament,
} from "./tournament-data.ts";

const LIST = "/tournaments";
const ENTRY = "**/api/v1/tournaments/*/entry";
const RUNNING = "Running now";
const CLOSING = "Counting the results";
const ENDED = "Ended in the last 30 days";
const RULES = [
  "Every attempt costs its own stake.",
  "The stake does not change the score.",
  "All attempts are added, so more attempts can give a higher score.",
  "An entry is only returned if the tournament is cancelled.",
];

const part = (page: Page, name: string): Locator => page.getByRole("region", { name, exact: true });
const ownPart = (page: Page): Locator => part(page, "Your entry");
const dialog = (page: Page): Locator => page.getByRole("dialog");
const enterButton = (page: Page): Locator =>
  ownPart(page).getByRole("button", { name: "Enter for 100 beads" });
const confirmation = (page: Page): Locator =>
  dialog(page).getByRole("button", { name: /^Enter for/ });

test.afterEach(async () => {
  await calm();
  await forgetTournaments();
});

/** A running tournament with three players, of whom the second one has no valid attempt. */
async function storeRunning(name: string) {
  const id = await storeTournament({ name });
  const first = await addRival(id, { performances: [600, 300] });
  await addRival(id, { performances: [] });
  const third = await addRival(id, { performances: [700] });
  return { id, first, third };
}

/** A tournament that ended an hour ago, with three places. */
async function storeFinalized(name: string) {
  const id = await storeTournament({ name, startsIn: -180, endsIn: -60, state: "finalized" });
  const first = await addRival(id, { performances: [900], result: { place: 1, prize: 150 } });
  await addRival(id, { performances: [800], result: { place: 2, prize: 90 } });
  await addRival(id, { performances: [700], result: { place: 3, prize: 60 } });
  return { id, first };
}

/** Registers a player who may enter, and opens the page of the tournament. */
async function openAsPlayer(page: Page, tournamentId: string): Promise<void> {
  await storeSessionsForEntry(await registerPlayer(page));
  await open(page, `${LIST}/${tournamentId}`);
}

// [test:tournaments/fr-019#1]
test("A guest reads the list and the page of a running tournament", async ({ page }) => {
  const { id, first, third } = await storeRunning("Winter Weekend");
  const scheduled = await storeTournament({ name: "Spring Weekend", startsIn: 90, endsIn: 200 });
  const over = await storeFinalized("Autumn Weekend");
  await open(page, LIST);
  const entry = part(page, RUNNING).getByRole("listitem").filter({ hasText: "Winter Weekend" });
  for (const text of [
    "Yarn Chase, Button Pairs",
    "Entry100 beads",
    "Pool300 beads",
    "1. 150 beads",
  ]) {
    await expect(entry).toContainText(text);
  }
  await expect(part(page, "Coming next")).toContainText("Spring Weekend");
  await expect(part(page, ENDED)).toContainText("Autumn Weekend");
  await showEverything(page);
  expect(await findAccessibilityViolations(page)).toEqual([]);

  await part(page, RUNNING).getByRole("link", { name: "Winter Weekend" }).click();
  await expect(page).toHaveURL(`${LIST}/${id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winter Weekend");
  const facts = part(page, "About this tournament");
  await expect(facts).toContainText(/Time left(59 min|1 hr)/);
  for (const text of ["StateRunning", "Players3", "Pool300 beads", "2. 90 beads", "3. 60 beads"]) {
    await expect(facts).toContainText(text);
  }
  await expect(part(page, "The rules").getByRole("listitem")).toHaveText(RULES);
  const rows = part(page, "Standings").getByRole("row");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText(first.nickname);
  await expect(rows.nth(1)).toContainText("9002 attempts");
  await expect(rows.nth(2)).toContainText(third.nickname);
  expect(await findAccessibilityViolations(page)).toEqual([]);
  await expect(ownPart(page).getByRole("link", { name: "Sign in to enter" })).toHaveAttribute(
    "href",
    `/sign-in?to=${encodeURIComponent(`${LIST}/${id}`)}`,
  );

  await open(page, `${LIST}/${scheduled}`);
  await expect(part(page, "About this tournament")).toContainText(/Starts in1 hr (29|30) min/);
  await expect(part(page, "Standings")).toHaveCount(0);

  await closeAccount(over.first.id);
  await open(page, `${LIST}/${over.id}`);
  const places = part(page, "Final places").getByRole("row");
  await expect(places).toHaveCount(4);
  await expect(places.nth(1)).toContainText(/1Former player9001 attempt150 beads/);
});

// [test:tournaments/fr-019-empty#1]
test("There is no running or scheduled tournament", async ({ page }) => {
  await storeFinalized("Autumn Weekend");
  await open(page, LIST);
  await expect(part(page, RUNNING)).toContainText("No tournament is running at the moment.");
  await expect(part(page, "Coming next")).toContainText("No tournament is planned at the moment.");
  await expect(part(page, CLOSING)).toHaveCount(0);
  await expect(part(page, ENDED).getByRole("link", { name: "Autumn Weekend" })).toBeVisible();
});

// [test:tournaments/fr-019-failure#1]
test("The tournaments cannot be loaded, and the page offers to try again", async ({ page }) => {
  const { id } = await storeRunning("Winter Weekend");
  await disturb("/v1/tournaments", "fail");
  await disturb(`/v1/tournaments/${id}`, "fail");
  await open(page, LIST);
  const running = part(page, RUNNING);
  await expect(running).toContainText("The arcade cannot reach this part at the moment.");
  await expect(part(page, ENDED).getByRole("button", { name: "Try again" })).toBeVisible();
  const response = await page.request.get(`${LIST}/${id}`);
  expect(response.status()).toBe(503);
  await open(page, `${LIST}/${id}`);
  await expect(page.getByRole("main")).toContainText(
    "The arcade cannot show this tournament right now.",
  );
  await calm();
  await page.getByRole("main").getByRole("link", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winter Weekend");

  await disturb("/v1/tournaments", "fail");
  await open(page, LIST);
  await expect(running.getByRole("button", { name: "Try again" })).toBeVisible();
  await calm();
  await running.getByRole("button", { name: "Try again" }).click();
  await expect(running.getByRole("link", { name: "Winter Weekend" })).toBeVisible();
  // Every section fails and recovers alone.
  await expect(part(page, ENDED).getByRole("button", { name: "Try again" })).toBeVisible();
});

// [test:tournaments/fr-019-closing#1]
test("A tournament whose end has passed with one open attempt is not among the running ones", async ({
  page,
}) => {
  const id = await storeTournament({ name: "Winter Weekend", startsIn: -120, endsIn: -1 });
  const rival = await addRival(id, { performances: [500] });
  await openAttempt(id, rival.id);
  await open(page, LIST);
  await expect(part(page, RUNNING)).toContainText("No tournament is running at the moment.");
  await part(page, CLOSING).getByRole("link", { name: "Winter Weekend" }).click();
  await expect(page.getByRole("main")).toContainText("The last open games still count");
  await expect(ownPart(page)).toContainText("The time to enter is over.");
  await expect(part(page, "Standings")).toContainText(rival.nickname);
});

// [test:tournaments/fr-019-listed#1]
test("A running tournament can be found by search engines, and a finalized one cannot", async ({
  page,
}) => {
  const { id } = await storeRunning("Winter Weekend");
  const over = await storeFinalized("Autumn Weekend");
  const response = await page.goto(`${LIST}/${id}?utm_source=friend`);
  expect(response?.headers()["x-robots-tag"]).toBeUndefined();
  expect(response?.headers()["cache-control"]).toBe("private, no-store");
  await expect(page).toHaveTitle("Winter Weekend – Knit Arcade");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${WEB}${LIST}/${id}`,
  );
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    /^A tournament with Yarn Chase, Button Pairs\. The entry costs 100 beads\. From .* UTC\.$/,
  );

  const ended = await page.goto(`${LIST}/${over.id}`);
  expect(ended?.status()).toBe(200);
  expect(ended?.headers()["x-robots-tag"]).toBe("noindex");
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  for (const missing of ["01941f2e-7a10-7c3e-9b52-0f6f5f0c1a77", "winter"]) {
    expect((await page.request.get(`${LIST}/${missing}`)).status()).toBe(404);
  }
});

/** Moves the focus with the keyboard until it is there. */
async function tabTo(page: Page, target: Locator): Promise<void> {
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(target).toBeFocused({ timeout: 50 });
  }).toPass({ intervals: [0], timeout: 15_000 });
}

// [test:tournaments/fr-019-keyboard#1]
test("A player enters with the keyboard only", async ({ page }) => {
  const { id } = await storeRunning("Winter Weekend");
  await openAsPlayer(page, id);
  await tabTo(page, enterButton(page));
  await page.keyboard.press("Enter");
  await tabTo(page, confirmation(page));
  await page.keyboard.press("Enter");
  await expect(ownPart(page)).toContainText("You take part.");
  await expect(dialog(page)).toBeHidden();
  // The button is gone, and the focus is where the entry is now.
  await expect(ownPart(page)).toBeFocused();

  const panel = part(page, "Play Yarn Chase");
  await tabTo(page, panel.getByRole("radio", { name: "10 beads" }));
  await page.keyboard.press("Space");
  await tabTo(page, panel.getByRole("button", { name: "Play with this stake" }));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/play/yarn-chase");
  const choice: unknown = await page.evaluate("history.state.launch");
  z.object({ mode: z.literal("paid"), stake: z.literal(10), tournamentId: z.literal(id) }).parse(
    choice,
  );
});

// [test:tournaments/fr-019-phone#1]
test("A player reads and enters at a width of 320 pixels", async ({ page }) => {
  const { id } = await storeRunning("Winter Weekend");
  await page.setViewportSize({ width: 320, height: 568 });
  await openAsPlayer(page, id);
  expect(await readOverflow(page)).toBe(0);
  await enterButton(page).click();
  await confirmation(page).scrollIntoViewIfNeeded();
  await expect(confirmation(page)).toBeInViewport();
  expect(await findAccessibilityViolations(page, "dialog")).toEqual([]);
  await confirmation(page).click();
  await expect(ownPart(page)).toContainText("You paid");
  await expect(part(page, "Play Button Pairs")).toBeVisible();
  // It appears slowly, and has too little contrast until then.
  await page.getByRole("button", { name: "Close the notice" }).click();
  expect(await readOverflow(page)).toBe(0);
  await showEverything(page);
  expect(await findAccessibilityViolations(page)).toEqual([]);
  await open(page, LIST);
  await expect(part(page, RUNNING)).toContainText("You take part");
  expect(await readOverflow(page)).toBe(0);
});

// [test:tournaments/fr-020#1]
test("A player sees the price, the balance afterwards and the rules before confirming", async ({
  page,
}) => {
  const { id } = await storeRunning("Winter Weekend");
  await openAsPlayer(page, id);
  let count = 0;
  await page.route(ENTRY, async (route) => {
    count += 1;
    await route.continue();
  });
  await enterButton(page).click();
  await expect(dialog(page).getByRole("definition")).toHaveText([
    "100 beads",
    "1,000 beads",
    "900 beads",
  ]);
  await expect(dialog(page).getByRole("listitem")).toHaveText(RULES);
  await dialog(page).getByRole("button", { name: "Close" }).click();
  await expect(dialog(page)).toBeHidden();
  await enterButton(page).click();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await page.reload();
  await expect(enterButton(page)).toBeVisible();
  expect(count).toBe(0);

  await enterButton(page).click();
  await changePrice(id, 200);
  await confirmation(page).click();
  await expect(dialog(page).getByRole("status")).toContainText("It is 200 beads now.");
  await expect(confirmation(page)).toHaveAccessibleName("Enter for 200 beads");
  await confirmation(page).click();
  await expect(ownPart(page)).toContainText("You paid200 beads");
  await expect(page.getByRole("banner")).toContainText("800");
});

test("An entry whose answer was lost is repeated with the same key, and paid once", async ({
  page,
}) => {
  const { id } = await storeRunning("Winter Weekend");
  await openAsPlayer(page, id);
  const keys: (string | null)[] = [];
  let isBroken = true;
  await page.route(ENTRY, async (route) => {
    keys.push(await route.request().headerValue("idempotency-key"));
    if (!isBroken) return route.continue();
    // The platform takes the entry once, but the browser never learns it.
    if (keys.length === 1) await route.fetch();
    return route.abort();
  });
  // What the page reads again would tell that the entry worked.
  await enterButton(page).click();
  await page.route(`**/api/v1/tournaments/${id}?*`, (route) => route.abort());
  await confirmation(page).click();
  await expect(dialog(page).getByRole("status")).toContainText(
    "We do not know yet whether you are in.",
    { timeout: 20_000 },
  );
  expect(keys).toHaveLength(4);
  isBroken = false;
  await page.unroute(`**/api/v1/tournaments/${id}?*`);
  await confirmation(page).click();
  await expect(ownPart(page)).toContainText("You take part.");
  expect(new Set(keys).size).toBe(1);
  await expect(page.getByRole("banner")).toContainText("900");
});

test("A new player learns how many games are missing", async ({ page }) => {
  const { id } = await storeRunning("Winter Weekend");
  await registerPlayer(page);
  await open(page, `${LIST}/${id}`);
  await expect(ownPart(page)).toContainText(
    "Before your first entry, finish 5 games more that you play for beads.",
  );
  await expect(enterButton(page)).toHaveCount(0);
});

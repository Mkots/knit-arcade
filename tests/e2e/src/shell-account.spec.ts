import { calm, disturb } from "@knit-arcade/browser/api-proxy";
import {
  changeWallet,
  describeSession,
  describeStitches,
  giveBooster,
} from "@knit-arcade/browser/ledger";
import { expect, followAccountMenu, registerPlayer, test } from "@knit-arcade/browser/player";
import { comeBack, LARGE, open, readOverflow, SMALL } from "@knit-arcade/browser/shell";
import type { Page } from "@playwright/test";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

const header = (page: Page) => page.getByRole("banner");
const boosters = (page: Page) => header(page).getByRole("list", { name: "Active boosters" });

test.afterEach(calm);

// [test:app-shell/fr-006#1]
test("A player sees both balances and the remaining time of a booster", async ({ page }) => {
  const email = await registerPlayer(page);
  await expect(header(page).getByText("1,000 beads")).toBeVisible();
  await expect(boosters(page)).toHaveCount(0);
  await changeWallet(email, (wallet, tx, id) => wallet.post(tx, describeStitches(id, 1)));
  // Half a minute more, so that the test may be slow. A minute that has begun counts.
  await giveBooster(email, "xp", 5 * HOUR_MS - MINUTE_MS / 2);
  await giveBooster(email, "loyalty", 20 * MINUTE_MS - MINUTE_MS / 2);
  await open(page, "/games");
  await expect(header(page).getByText("1,000 beads")).toBeVisible();
  await expect(header(page).getByText("1 stitch", { exact: true })).toBeVisible();
  await expect(boosters(page).getByRole("listitem")).toHaveText([
    "XP booster: 5 hr left",
    "Stitch booster: 20 min left",
  ]);
  // They are part of the page already when it arrives.
  const arrived = await (await page.request.get("/games")).text();
  expect(arrived).toContain("1,000 beads");
  expect(arrived).toContain("XP booster: 5 hr left");

  // Something else has changed the balance meanwhile, and the visitor comes back to the page.
  await changeWallet(email, (wallet, tx, id) => wallet.post(tx, describeSession(id, 50)));
  await comeBack(page);
  await expect(header(page).getByText("950 beads")).toBeVisible();

  await followAccountMenu(page, "Progress");
  await expect(page).toHaveURL("/progress");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Progress");
  await expect(boosters(page)).toBeVisible();
  await expect(header(page).getByRole("link", { name: "Your account" })).toBeHidden();
  await followAccountMenu(page, "Your account");
  await expect(page).toHaveURL("/account");
});

// [test:app-shell/fr-006-guest#1]
test("A guest sees how to sign in and to create an account, and no balance", async ({ page }) => {
  const questions: string[] = [];
  page.on("request", (request) => questions.push(new URL(request.url()).pathname));
  await open(page, "/games");
  await expect(header(page).getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(header(page).getByRole("link", { name: "Create an account" })).toBeVisible();
  await expect(header(page)).not.toContainText(/beads|stitches|booster/i);
  await expect(header(page).getByRole("button", { name: "Account" })).toHaveCount(0);
  expect(questions).not.toContain("/api/v1/wallet");
  expect(questions).not.toContain("/api/v1/boosters");
});

// [test:app-shell/fr-006-unavailable#1]
test("A player opens a page while the wallet does not answer", async ({ page }) => {
  await registerPlayer(page);
  await disturb("/v1/wallet", "wait");
  const start = Date.now();
  await open(page, "/games");
  expect(Date.now() - start).toBeLessThan(4000);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Games");
  await expect(header(page)).not.toContainText(/\d (beads|stitches)/);

  await disturb("/v1/wallet", "fail");
  await open(page, "/games");
  await expect(header(page).getByText("Beads and stitches unavailable")).toBeVisible();
  await expect(header(page)).not.toContainText(/\d (beads|stitches)/);
  await calm();
  await comeBack(page);
  await expect(header(page).getByText("1,000 beads")).toBeVisible();
});

test("A player opens a page while the boosters do not answer", async ({ page }) => {
  const email = await registerPlayer(page);
  await giveBooster(email, "xp", HOUR_MS);
  await disturb("/v1/boosters", "wait");
  const start = Date.now();
  await open(page, "/games");
  expect(Date.now() - start).toBeLessThan(4000);
  await expect(header(page).getByText("1,000 beads")).toBeVisible();

  await disturb("/v1/boosters", "fail");
  await open(page, "/games");
  await expect(header(page).getByText("Boosters unavailable")).toBeVisible();
  await expect(boosters(page)).toHaveCount(0);
  await expect(header(page).getByText("1,000 beads")).toBeVisible();
  await calm();
  await comeBack(page);
  await expect(boosters(page)).toContainText("XP booster");
});

// [test:app-shell/fr-006-clock#1]
test("The clock of the device is 1 hour ahead and a booster ends in 2 hours", async ({ page }) => {
  const email = await registerPlayer(page);
  await giveBooster(email, "xp", 2 * HOUR_MS - MINUTE_MS / 2);
  await page.clock.install({ time: Date.now() + HOUR_MS });
  await open(page, "/games");
  await expect(boosters(page)).toHaveText("XP booster: 2 hr left");

  // It counts on without another answer.
  await page.route("**/api/v1/boosters", () => new Promise(() => {}));
  await page.clock.runFor(10 * MINUTE_MS);
  await expect(boosters(page)).toHaveText("XP booster: 1 hr 50 min left");
  await page.unroute("**/api/v1/boosters");
  await comeBack(page);
  await expect(boosters(page)).toHaveText("XP booster: 2 hr left");
});

// [test:app-shell/fr-006-ended#1]
test.describe("A booster ends while the page stays open", () => {
  test("and the platform says so", async ({ page }) => {
    const email = await registerPlayer(page);
    await giveBooster(email, "xp", 8000);
    await giveBooster(email, "loyalty", HOUR_MS);
    await open(page, "/games");
    await expect(boosters(page).getByRole("listitem")).toHaveCount(2);
    await expect(boosters(page)).toContainText("XP booster: 1 min left");
    await expect(boosters(page)).not.toContainText("XP booster", { timeout: 15_000 });
    await expect(boosters(page)).toContainText("Stitch booster");
  });

  test("and nobody answers", async ({ page }) => {
    const email = await registerPlayer(page);
    await giveBooster(email, "xp", 5 * MINUTE_MS);
    await page.clock.install({ time: Date.now() });
    await open(page, "/games");
    await expect(boosters(page)).toBeVisible();
    await page.route("**/api/v1/boosters", () => new Promise(() => {}));
    // Within a minute after its end.
    await page.clock.runFor(6 * MINUTE_MS);
    await expect(boosters(page)).toHaveCount(0);
  });
});

test("A player with 1,234,567 beads sees a short number on a small screen", async ({ page }) => {
  const email = await registerPlayer(page);
  await changeWallet(email, (wallet, tx, id) => wallet.post(tx, describeSession(id, -1_233_567)));
  await giveBooster(email, "xp", 23 * HOUR_MS + 59 * MINUTE_MS);
  await giveBooster(email, "loyalty", 23 * HOUR_MS + 59 * MINUTE_MS);
  await page.setViewportSize({ ...SMALL, width: 320 });
  await open(page, "/games");
  await expect(header(page).getByText("1.2M beads")).toBeVisible();
  await expect(header(page)).toMatchAriaSnapshot(`- text: /1,234,567 beads/`);
  expect(await readOverflow(page)).toBe(0);
  await page.setViewportSize(LARGE);
  await expect(header(page).getByText("1.2M beads")).toBeHidden();
  await expect(header(page).getByText("1,234,567 beads")).toBeInViewport();
});

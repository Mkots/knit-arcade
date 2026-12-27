import type { Page } from "@playwright/test";

import { calm, disturb } from "./api-proxy.ts";
import { changeWallet, describeSession, describeStitches } from "./ledger.ts";
import { expect, followAccountMenu, registerPlayer, test } from "./player.ts";
import { comeBack, LARGE, open, readOverflow, SMALL } from "./shell.ts";

// The tags `test:app-shell/fr-006`, `-guest` and `-unavailable` belong above these tests as soon as the header shows boosters (014).
// The cases `-clock` and `-ended` are only about boosters and are still missing. See specs/025-app-shell/tasks.md.

const header = (page: Page) => page.getByRole("banner");

test.afterEach(calm);

test("A player sees both balances and a menu to progress and account on every page", async ({
  page,
}) => {
  const email = await registerPlayer(page);
  await changeWallet(email, (wallet, tx, id) => wallet.post(tx, describeStitches(id, 1)));
  await open(page, "/games");
  await expect(header(page).getByText("1,000 beads")).toBeVisible();
  await expect(header(page).getByText("1 stitch", { exact: true })).toBeVisible();
  // They are part of the page already when it arrives.
  expect(await (await page.request.get("/games")).text()).toContain("1,000 beads");

  // Something else has changed the balance meanwhile, and the visitor comes back to the page.
  await changeWallet(email, (wallet, tx, id) => wallet.post(tx, describeSession(id, 50)));
  await comeBack(page);
  await expect(header(page).getByText("950 beads")).toBeVisible();

  await followAccountMenu(page, "Progress");
  await expect(page).toHaveURL("/progress");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Progress");
  await expect(header(page).getByRole("link", { name: "Your account" })).toBeHidden();
  await followAccountMenu(page, "Your account");
  await expect(page).toHaveURL("/account");
});

test("A guest sees how to sign in and to create an account, and no balance", async ({ page }) => {
  const questions: string[] = [];
  page.on("request", (request) => questions.push(new URL(request.url()).pathname));
  await open(page, "/games");
  await expect(header(page).getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(header(page).getByRole("link", { name: "Create an account" })).toBeVisible();
  await expect(header(page)).not.toContainText(/beads|stitches/i);
  await expect(header(page).getByRole("button", { name: "Account" })).toHaveCount(0);
  expect(questions).not.toContain("/api/v1/wallet");
});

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

test("A player with 1,234,567 beads sees a short number on a small screen", async ({ page }) => {
  const email = await registerPlayer(page);
  await changeWallet(email, (wallet, tx, id) => wallet.post(tx, describeSession(id, -1_233_567)));
  await page.setViewportSize({ ...SMALL, width: 320 });
  await open(page, "/games");
  await expect(header(page).getByText("1.2M beads")).toBeVisible();
  await expect(header(page)).toMatchAriaSnapshot(`- text: /1,234,567 beads/`);
  expect(await readOverflow(page)).toBe(0);
  await page.setViewportSize(LARGE);
  await expect(header(page).getByText("1.2M beads")).toBeHidden();
  await expect(header(page).getByText("1,234,567 beads")).toBeInViewport();
});

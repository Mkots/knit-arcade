import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { CMS } from "@knit-arcade/browser/addresses";
import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";

import { setPlatform, signIn } from "./panel.ts";
import { PLAYER } from "./player.ts";

/** Our part of a page. The frame around it comes from Payload. */
const CONTENT = ".arcade";
const REASON = "Lost prize after the failure of 4 January";

test.afterEach(async () => setPlatform("open"));

/** Finds the player with the keyboard. */
async function findPlayer(page: Page): Promise<Locator> {
  await page.goto(`${CMS}/admin/players`);
  const value = page.getByLabel("Exact value");
  const player = page.getByRole("region", { name: `Player ${PLAYER.nickname}`, exact: true });
  // Before the page listens, it forgets the input.
  await expect(async () => {
    await value.fill(PLAYER.nickname);
    await value.press("Enter");
    await expect(player).toBeVisible({ timeout: 2000 });
  }).toPass();
  return player;
}

async function openPlayer(browser: Browser): Promise<{ page: Page; player: Locator }> {
  const page = await signIn(browser, "Mara");
  return { page, player: await findPlayer(page) };
}

const beadsOf = (player: Locator) => player.locator("dl > div").filter({ hasText: /^Beads/ });
const readBeads = async (player: Locator) => {
  const text = await beadsOf(player).textContent();
  return Number(text?.replace(/\D/g, ""));
};

// [test:content-management/fr-015-confirm#1]
test("A command names its target and effect and is confirmed without a mouse", async ({
  browser,
}) => {
  const { page, player } = await openPlayer(browser);
  await expect(player).toContainText("otter@knit-arcade.test (confirmed)");
  const beads = await readBeads(player);
  const open = player.getByRole("button", { name: "Adjust a balance" });
  await open.press("Enter");

  const dialog = page.getByRole("dialog", { name: "Adjust the balance" });
  await expect(dialog).toContainText(`For: ${PLAYER.nickname}`);
  await dialog.getByLabel("Amount").fill("500");
  await expect(dialog).toContainText("The player gets 500 beads.");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Too short");
  const confirm = dialog.getByRole("button", { name: "Adjust the balance" });
  await confirm.press("Enter");
  await expect(dialog).toBeVisible();
  expect(await findAccessibilityViolations(page, "dialog")).toEqual([]);

  await dialog.getByLabel(/^Reason/).fill(REASON);
  await confirm.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(player).toContainText(`${PLAYER.nickname} has ${beads + 500} beads now`);
  await expect(beadsOf(player)).toContainText(String(beads + 500));

  await open.press("Enter");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  expect(await findAccessibilityViolations(page, CONTENT)).toEqual([]);
  await page.context().close();
});

test("A refusal can be corrected, and an open result is asked for again without a second effect", async ({
  browser,
}) => {
  const { page, player } = await openPlayer(browser);
  const beads = await readBeads(player);
  await player.getByRole("button", { name: "Adjust a balance" }).click();
  const dialog = page.getByRole("dialog");
  const amount = dialog.getByLabel("Amount");
  const confirm = dialog.getByRole("button", { name: "Adjust the balance" });
  await amount.fill("-100000");
  await dialog.getByLabel(/^Reason/).fill(REASON);
  await confirm.click();
  await expect(dialog.getByRole("alert")).toHaveText(`The player has ${beads} beads`);

  await setPlatform("lose-answers");
  await amount.fill("20");
  await confirm.click();
  await expect(dialog.getByRole("alert")).toContainText("The result is not known", {
    timeout: 20_000,
  });
  await expect(amount).toBeDisabled();
  await setPlatform("open");
  await dialog.getByRole("button", { name: "Ask for the result again" }).click();
  await expect(player).toContainText(`has ${beads + 20} beads now`);
  await expect(beadsOf(player)).toContainText(String(beads + 20));
  await page.context().close();
});

test("The histories open 50 entries at a time, and a session leads to its transactions", async ({
  browser,
}) => {
  const { page, player } = await openPlayer(browser);
  await player.getByRole("button", { name: "Show transactions" }).click();
  const transactions = page.getByRole("region", { name: "Transactions", exact: true });
  await expect(transactions.getByRole("row")).toHaveCount(51);
  await transactions.getByRole("button", { name: "Load older entries" }).click();
  await expect(transactions.getByRole("row")).toHaveCount(61);
  await expect(transactions).toContainText("60 entries, these are all");

  await transactions.getByLabel("Kind").fill("admin_adjustment");
  await transactions.getByRole("button", { name: "Filter" }).click();
  await expect(transactions).toContainText("There are no transactions.");

  await player.getByRole("button", { name: "Show sessions" }).click();
  const sessions = page.getByRole("region", { name: "Sessions", exact: true });
  await expect(sessions.getByRole("row")).toHaveCount(3);
  await sessions
    .getByRole("button", { name: /^Show transactions of/ })
    .first()
    .click();
  await expect(transactions.getByRole("row")).toHaveCount(2);
  expect(await findAccessibilityViolations(page, CONTENT)).toEqual([]);

  await setPlatform("lose-answers");
  await transactions.getByRole("button", { name: "Filter" }).click();
  await expect(transactions.getByRole("alert")).toContainText("The platform does not answer", {
    timeout: 20_000,
  });
  await expect(transactions.getByRole("row")).toHaveCount(0);
  await setPlatform("open");
  await transactions.getByRole("button", { name: "Ask again" }).click();
  await expect(transactions.getByRole("row")).toHaveCount(2);
  await page.context().close();
});

test("A part is switched off, a tournament is cancelled, and both are in the audit", async ({
  browser,
}) => {
  const page = await signIn(browser, "Jonas");
  const confirm = async (title: string) => {
    const dialog = page.getByRole("dialog", { name: title });
    await dialog.getByLabel(/^Reason/).fill(REASON);
    await dialog.getByRole("button", { name: title }).click();
    await expect(dialog).toHaveCount(0);
  };
  await page.getByRole("link", { name: "Switches" }).click();
  await page.getByRole("button", { name: "Switch off: Exchange" }).click();
  await confirm("Switch off: Exchange");
  await expect(page.getByRole("button", { name: "Switch on: Exchange" })).toBeVisible();
  expect(await findAccessibilityViolations(page, CONTENT)).toEqual([]);

  await page.getByRole("link", { name: "Cancel a tournament" }).click();
  await page.getByLabel("Identifier of the tournament").fill(PLAYER.id);
  await page.getByRole("button", { name: "Continue" }).click();
  await confirm("Cancel the tournament");
  await expect(page.getByText("10 entries were returned")).toBeVisible();
  expect(await findAccessibilityViolations(page, CONTENT)).toEqual([]);

  await page.getByRole("link", { name: "Audit", exact: true }).click();
  const platform = page.getByRole("region", { name: "In the platform", exact: true });
  await platform.getByLabel("Action").selectOption("switch.change");
  await platform.getByRole("button", { name: "Filter" }).click();
  await expect(platform.getByRole("row")).toHaveCount(2);
  await expect(platform.getByRole("row").last()).toContainText(REASON);
  expect(await findAccessibilityViolations(page, CONTENT)).toEqual([]);

  await page.getByRole("link", { name: "In the CMS" }).click();
  const cms = page.getByRole("region", { name: "In the CMS", exact: true });
  await expect(cms.getByRole("row").nth(1)).toContainText("sign-in");
  await page.context().close();
});

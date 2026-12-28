import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { readOverflow, storePreferences } from "@knit-arcade/browser/shell";
import type { Page } from "@playwright/test";

import {
  beReady,
  gameIn,
  openWithChoice,
  standInForGameServer,
  standInForPlatform,
} from "./play-stand-ins.ts";

const STAKE = 10;
/** The balance after the stake, and the price of a continue. */
const BEADS = 990;
const PRICE = 5;

const question = (page: Page) => page.getByRole("dialog", { name: "Buy another try?" });
const refuse = (page: Page) => question(page).getByRole("button", { name: "No, thanks" });
const confirm = (page: Page) => question(page).getByRole("button", { name: `Buy for ${PRICE}` });
const ask = (page: Page) =>
  gameIn(page).getByRole("button", { name: "Buy a continue" }).click({ noWaitAfter: true });
const answer = (page: Page) => gameIn(page).getByLabel("Answer to Buy a continue");

/** A defeated player, whose platform and Game Server are the test. */
async function openDefeat(page: Page) {
  await registerPlayer(page);
  const platform = await standInForPlatform(page);
  const server = await standInForGameServer(page);
  await openWithChoice(page, { mode: "paid", stake: STAKE, operationKey: crypto.randomUUID() });
  await beReady(page);
  if (platform.session === undefined) throw new Error("Nothing was charged");
  platform.session = {
    ...platform.session,
    state: "awaiting_continue",
    startedAt: "2026-12-27T12:00:01.000Z",
    offer: { number: 1, price: PRICE, expiresAt: "2026-12-27T12:05:00.000Z" },
  };
  server.send({ type: "continue_offered", number: 1, continuesLeft: 2, expiresInMs: 60_000 });
  await expect(gameIn(page).getByLabel("Session", { exact: true })).toContainText("continuesLeft");
  return { platform, server };
}

const isReady = (page: Page) => expect(confirm(page)).not.toHaveAttribute("aria-disabled", "true");

// [test:game-integration/fr-010-browser#1]
test("A purchase is only made after the player has confirmed name, price and balance", async ({
  page,
}) => {
  const { platform, server } = await openDefeat(page);
  await ask(page);
  await expect(question(page)).toContainText("Game Sandbox");
  await expect(question(page)).toContainText(`Price${PRICE} beads`);
  await expect(question(page)).toContainText(`Your balance${BEADS} beads`);
  await isReady(page);
  expect(platform.beads).toBe(BEADS);
  expect(platform.requests.filter(({ path }) => path.endsWith("/continues"))).toEqual([]);

  await confirm(page).click();
  await expect(answer(page)).toContainText('"status":"completed"');
  expect(platform.beads).toBe(BEADS - PRICE);
  expect(server.received.at(-1)).toEqual({ type: "continue", ticket: "ticket-continue" });
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("A player with too few beads can only close the question", async ({ page }) => {
  const { platform } = await openDefeat(page);
  platform.beads = PRICE - 1;
  await ask(page);
  await expect(question(page)).toContainText("You do not have enough beads for this.");
  await expect(confirm(page)).toHaveCount(0);
  await question(page).getByRole("button", { name: "Close" }).click();
  await expect(answer(page)).toContainText("insufficient_balance");
});

// [test:game-integration/fr-011#1]
test.describe("The confirmation is protected", () => {
  test("from quick taps and keys at the moment when it opens", async ({ page }) => {
    await page.clock.install();
    const { platform } = await openDefeat(page);
    // The time of the page only passes with the test from here on.
    await page.clock.pauseAt(Date.now() + 1000);
    await ask(page);
    await question(page).waitFor();
    await expect(refuse(page)).toBeFocused();
    for (const button of [confirm(page), refuse(page)]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one tap after the other
      await button.click({ clickCount: 2, force: true });
    }
    for (const key of ["Escape", "Escape", "Enter", "Space"]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one key after the other
      await page.keyboard.press(key);
    }
    await expect(question(page)).toBeVisible();
    expect(platform.beads).toBe(BEADS);

    await page.clock.runFor(500);
    await isReady(page);
    await refuse(page).click();
    await expect(question(page)).toHaveCount(0);
    expect(platform.beads).toBe(BEADS);
  });

  test("from the game behind it, which gets no input", async ({ page }) => {
    const { server } = await openDefeat(page);
    const frame = await page.locator("iframe").boundingBox();
    if (frame === null) throw new Error("There is no frame");
    await ask(page);
    await isReady(page);
    const before = server.received.length;
    // A game may take the focus by itself, which an inert frame does not prevent.
    await gameIn(page)
      .getByRole("button", { name: "Leave the session", includeHidden: true })
      .evaluate((button) => button.focus());
    await expect(refuse(page)).toBeFocused();
    // Beside the question, where the buttons of the game are.
    await page.mouse.click(frame.x + 5, frame.y + 5);
    await expect(question(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(question(page)).toHaveCount(0);
    await expect(answer(page)).toContainText("cancelled");
    expect(server.received).toHaveLength(before);
  });
});

// [test:game-integration/sc-002#1]
test.describe("A purchase can be decided by everybody", () => {
  test("with the keyboard alone", async ({ page }) => {
    const { platform, server } = await openDefeat(page);
    const buy = gameIn(page).getByRole("button", { name: "Buy a continue" });
    await buy.focus();
    await page.keyboard.press("Enter");
    await isReady(page);
    await expect(refuse(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(answer(page)).toContainText("cancelled");
    await expect(page.locator("iframe")).toBeFocused();
    expect(platform.beads).toBe(BEADS);

    // Another offer is another occasion.
    if (platform.session === undefined) throw new Error("Nothing was charged");
    const offer = { number: 2, price: PRICE, expiresAt: "2026-12-27T12:05:00.000Z" } as const;
    platform.session = { ...platform.session, offer };
    server.send({ type: "continue_offered", number: 2, continuesLeft: 1, expiresInMs: 60_000 });
    await buy.focus();
    await expect(async () => {
      await page.keyboard.press("Enter");
      await expect(question(page)).toBeVisible({ timeout: 500 });
    }).toPass();
    await isReady(page);
    await page.keyboard.press("Shift+Tab");
    await expect(confirm(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(answer(page)).toContainText('"status":"completed"');
    expect(platform.beads).toBe(BEADS - PRICE);
  });

  for (const theme of ["light", "dark"] as const) {
    test(`on a screen that is 320 pixels wide, in the ${theme} theme`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await storePreferences(page, { theme });
      const { platform } = await openDefeat(page);
      await ask(page);
      await isReady(page);
      expect(await readOverflow(page)).toBe(0);
      expect(await findAccessibilityViolations(page, "dialog[open]")).toEqual([]);
      const box = await question(page).boundingBox();
      expect(box?.width).toBeLessThanOrEqual(320);
      await confirm(page).click();
      await expect(answer(page)).toContainText('"status":"completed"');
      expect(platform.beads).toBe(BEADS - PRICE);
    });
  }
});

test("An extra attempt begins in the same frame, and its result is shown", async ({ page }) => {
  await registerPlayer(page);
  const platform = await standInForPlatform(page);
  const server = await standInForGameServer(page);
  await openWithChoice(page);
  await beReady(page);
  await gameIn(page).getByRole("button", { name: "Leave the session" }).click();
  await expect(page.getByRole("heading", { name: "Your result" })).toBeVisible();
  if (platform.session === undefined) throw new Error("Nothing was charged");
  const first = platform.session.id;
  const refund = { reason: "module_crash", amount: STAKE } as const;
  platform.session = { ...platform.session, state: "refunded", refund };

  await gameIn(page)
    .getByRole("button", { name: "Buy an extra attempt" })
    .click({ noWaitAfter: true });
  const dialog = page.getByRole("dialog", { name: "Buy another attempt?" });
  await expect(dialog).toContainText(`Price${STAKE} beads`);
  const buy = dialog.getByRole("button", { name: `Buy for ${STAKE} beads` });
  await expect(buy).not.toHaveAttribute("aria-disabled", "true");
  await buy.click();
  await server.waitFor("hello", 2);
  await expect(page.getByRole("heading", { name: "Your result" })).toHaveCount(0);
  await expect(page.getByRole("main").locator("output")).toHaveText(
    "You are playing. The result counts.",
  );
  expect(platform.session.id).not.toBe(first);
  await expect(page.locator("iframe")).toHaveCount(1);
});

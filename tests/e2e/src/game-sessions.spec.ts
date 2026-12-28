import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { storePastSession } from "@knit-arcade/browser/past-sessions";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { open, readOverflow } from "@knit-arcade/browser/shell";
import type { GameSession } from "@knit-arcade/contracts";
import type { Page } from "@playwright/test";

import {
  beReady,
  gameIn,
  openWithChoice,
  standInForGameServer,
  standInForPlatform,
} from "./play-stand-ins.ts";

const list = (page: Page) => page.getByRole("region", { name: "Games that are over" });
const entries = (page: Page) => list(page).getByRole("listitem");
const details = (page: Page) => page.getByRole("region", { name: "How it went" });

/** What the features behind the settlement store in a session. */
const effects = (loyalty: object) => ({
  loyalty,
  progression: { xp: 86, boosted: false, activeDayXp: 0, levels: [] },
  tournament: null,
});

test("A settled and a refunded session explain what they cost and returned", async ({ page }) => {
  const email = await registerPlayer(page);
  const settled = await storePastSession(email, {
    effects: effects({ stitches: 75 }),
    continueState: "applied",
  });
  await storePastSession(email, {
    chargedAt: new Date("2026-12-27T13:00:00.000Z"),
    stake: 10,
    refundReason: "module_crash",
  });
  await open(page, "/wallet");
  await page.getByRole("link", { name: "Your past games" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your past games");
  await expect(entries(page)).toHaveCount(2);
  for (const text of ["Yarn Chase", "Stake returned", "10 beads"]) {
    await expect(entries(page).first()).toContainText(text);
  }
  for (const text of ["Yarn Chase", "Finished", "50 beads", "Further tries: 1", "54 beads"]) {
    await expect(entries(page).last()).toContainText(text);
  }

  await entries(page).last().getByRole("link").click();
  await expect(page).toHaveURL(`/sessions/${settled}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Yarn Chase");
  for (const text of [
    "Stake50 beads",
    "Try 1 for 25 beads, played",
    "You finished the game.",
    "Score480",
    "Performance720 of 1,000",
    "Paid75 beads",
    "Won54 beads",
    "Stitches75",
    "You gained 86 XP.",
  ]) {
    await expect(details(page)).toContainText(text);
  }
  await expect(details(page)).not.toContainText("more stitches can follow");

  await page.goBack();
  await entries(page).first().getByRole("link").click();
  await expect(details(page)).toContainText("The game broke.");
  await expect(details(page)).toContainText("Your 10 beads came back.");
});

test("A session of somebody else is not here", async ({ page, browser }) => {
  const other = await browser.newContext();
  const stranger = await registerPlayer(await other.newPage());
  await other.close();
  const id = await storePastSession(stranger);
  await registerPlayer(page);
  await open(page, `/sessions/${id}`);
  await expect(details(page)).toContainText("This is not here any more.");
  await expect(page.getByRole("main")).not.toContainText("Yarn Chase");
});

test("A guest is asked to sign in", async ({ page }) => {
  await page.goto("/sessions");
  await expect(page).toHaveURL("/sign-in?to=%2Fsessions");
});

// [test:game-sessions/fr-020-empty#1]
test("A player without a past session is led to the games", async ({ page }) => {
  await registerPlayer(page);
  await open(page, "/sessions");
  await expect(list(page)).toContainText("You have not finished a game for beads yet.");
  await list(page).getByRole("link", { name: "Choose a game" }).click();
  await expect(page).toHaveURL("/games");
});

function settle(session: GameSession): GameSession {
  return {
    ...session,
    state: "settled",
    manifest: null,
    startedAt: "2026-12-27T12:00:01.000Z",
    endedAt: "2026-12-27T12:02:01.000Z",
    result: {
      outcome: "abandoned",
      score: 120,
      performance: 300,
      durationMs: 120_000,
      spend: 10,
      payout: 4,
      returned: 0,
    },
    effects: {
      loyalty: { stitches: 10 },
      progression: { xp: 13, boosted: false, activeDayXp: 0, levels: [] },
      tournament: null,
    },
  };
}

// [test:game-sessions/fr-020-loading#1]
test("The result waits for the settlement and shows the numbers of the game meanwhile", async ({
  page,
}) => {
  await registerPlayer(page);
  const platform = await standInForPlatform(page);
  await standInForGameServer(page);
  await openWithChoice(page);
  await beReady(page);
  await gameIn(page).getByRole("button", { name: "Leave the session" }).click();
  const main = page.getByRole("main");
  await expect(main).toContainText("Score120");
  await expect(main).toContainText("The beads are being counted…");
  await expect(main).not.toContainText("Won");

  if (platform.session === undefined) throw new Error("Nothing was charged");
  platform.session = settle(platform.session);
  await expect(main).toContainText("Won4 beads");
  await expect(main).toContainText("Stitches10");
  await expect(main).toContainText("You gained 13 XP.");
  await expect(main).toContainText("Score120");
});

// [test:game-sessions/fr-020-provisional#1]
test("The stitches of a session before the closing of the last season are provisional", async ({
  page,
}) => {
  const email = await registerPlayer(page);
  const id = await storePastSession(email, {
    effects: effects({ stitches: 50, provisional: true }),
  });
  await open(page, `/sessions/${id}`);
  await expect(details(page)).toContainText("Stitches50");
  await expect(details(page)).toContainText("more stitches can follow");
  await expect(details(page).getByRole("link", { name: "Look at your stitches" })).toHaveAttribute(
    "href",
    "/loyalty",
  );
});

// [test:game-sessions/fr-020-keyboard#1]
test("A player opens a past session with the keyboard only", async ({ page }) => {
  const email = await registerPlayer(page);
  for (let index = 0; index < 21; index += 1) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- the order does not matter, the database has few connections
    await storePastSession(email, { chargedAt: new Date(Date.UTC(2026, 11, 1, index)) });
  }
  await open(page, "/sessions");
  await expect(entries(page)).toHaveCount(20);
  const tabTo = async (name: string, last: boolean): Promise<void> => {
    const links = list(page).getByRole(name === "Show more" ? "button" : "link", { name });
    const target = last ? links.last() : links.first();
    await expect(async () => {
      await page.keyboard.press("Tab");
      await expect(target).toBeFocused({ timeout: 100 });
    }).toPass({ intervals: [0] });
  };
  await tabTo("Show more", false);
  await page.keyboard.press("Enter");
  await expect(entries(page)).toHaveCount(21);
  await expect(entries(page).last()).toBeFocused();
  await tabTo("Yarn Chase", true);
  await page.keyboard.press("Enter");
  await expect(details(page)).toContainText("Won54 beads");
});

// [test:game-sessions/fr-020-phone#1]
test("The past sessions fit on a phone with a width of 320 pixels", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const email = await registerPlayer(page);
  const id = await storePastSession(email, {
    effects: effects({ stitches: 75, provisional: true }),
    continueState: "returned",
  });
  for (const path of ["/sessions", `/sessions/${id}`]) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one page after the other
    await open(page, path);
    // oxlint-disable-next-line eslint/no-await-in-loop -- one page after the other
    await expect(page.getByRole("main")).toContainText("Won");
    // oxlint-disable-next-line eslint/no-await-in-loop -- one page after the other
    expect(await readOverflow(page)).toBe(0);
    // oxlint-disable-next-line eslint/no-await-in-loop -- one page after the other
    expect(await findAccessibilityViolations(page, "main")).toEqual([]);
  }
});

import { randomUUID } from "node:crypto";

import { SANDBOX } from "@knit-arcade/browser/addresses";
import { createGame, publish } from "@knit-arcade/browser/games";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { PLAYABLE } from "@knit-arcade/browser/registry";
import type { GameSession } from "@knit-arcade/contracts";
import type { Page } from "@playwright/test";

import {
  beReady,
  gameIn,
  openWithChoice,
  paidSession,
  standInForGameServer,
  standInForPlatform,
} from "./play-stand-ins.ts";

const status = (page: Page) => page.getByRole("main").locator("output");
const press = (page: Page, name: string) => gameIn(page).getByRole("button", { name }).click();
const leave = (page: Page) => page.getByRole("button", { name: "Leave the game" });
const question = (page: Page) => page.getByRole("dialog", { name: "Leave the game?" });

/** A signed-in player whose platform and Game Server are the test. */
async function preparePlayer(page: Page, session?: GameSession) {
  await registerPlayer(page);
  const platform = await standInForPlatform(page, session);
  const server = await standInForGameServer(page);
  return { platform, server };
}

async function openPaidSession(page: Page) {
  const standIns = await preparePlayer(page);
  await openWithChoice(page);
  await beReady(page);
  return standIns;
}

// [test:game-integration/fr-001#1]
test("A visitor plays a game in a frame that cannot leave its place", async ({ page, context }) => {
  await standInForGameServer(page);
  await page.goto(`/play/${PLAYABLE}`);
  await beReady(page);
  const frame = page.frames().find((candidate) => candidate.url().startsWith(SANDBOX));
  if (frame === undefined) throw new Error("There is no frame of the sandbox");

  const surprises: string[] = [];
  page.on("dialog", (dialog) => {
    surprises.push("dialog");
    void dialog.dismiss();
  });
  page.on("download", () => surprises.push("download"));
  context.on("page", () => surprises.push("window"));

  const address = page.url();
  // With a gesture of the visitor, which a browser asks for before it allows most of it.
  await press(page, "Send a command");
  const attempt = (run: () => unknown): Promise<string> =>
    frame.evaluate(run).then(String, (error: unknown) => String(error));

  const elsewhere = attempt(() => {
    if (window.top !== null) window.top.location.href = "https://elsewhere.example/";
  });
  expect(await elsewhere).toContain("SecurityError");
  expect(await attempt(() => window.open("https://elsewhere.example/"))).toBe("null");
  expect(await attempt(() => window.confirm("Really?"))).toBe("false");
  await attempt(() => {
    const href = URL.createObjectURL(new Blob(["wool"]));
    Object.assign(document.createElement("a"), { href, download: "wool.txt" }).click();
  });

  for (const run of [
    () => navigator.mediaDevices.getUserMedia({ video: true }),
    () => navigator.mediaDevices.getUserMedia({ audio: true }),
    () => navigator.clipboard.readText(),
    () => navigator.clipboard.writeText("wool"),
  ]) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one question after the other
    expect(await attempt(run), String(run)).toContain("NotAllowedError");
  }
  const location = attempt(async () => {
    const { promise, resolve } = Promise.withResolvers<number | string>();
    navigator.geolocation.getCurrentPosition(
      () => resolve("allowed"),
      ({ code }) => resolve(code),
    );
    return promise;
  });
  // PERMISSION_DENIED
  expect(await location).toBe("1");
  const payment = attempt(() => {
    const total = { label: "Wool", amount: { currency: "EUR", value: "1" } };
    return new PaymentRequest([{ supportedMethods: "https://pay.example/" }], { total }).show();
  });
  expect(await payment).toContain("SecurityError");
  expect(page.url()).toBe(address);
  expect(surprises).toEqual([]);
});

// [test:game-integration/fr-003-file#1]
test("A game from the file is opened as a demo without a choice", async ({ page }) => {
  const { platform, server } = await preparePlayer(page);
  await page.goto(`/play/${PLAYABLE}`);
  await beReady(page);
  expect(server.received).toMatchObject([{ type: "hello", mode: "demo" }]);
  expect(platform.charges()).toBe(0);
});

// [test:game-integration/fr-003-link#1]
test("A link to the play page is opened without a choice and leads to the page of the game", async ({
  page,
}) => {
  const gameId = `linked-${randomUUID().slice(0, 8)}`;
  const change = createGame(gameId, "Linked Game", { capabilities: ["play"] });
  await publish(change());
  try {
    const { platform, server } = await preparePlayer(page);
    await page.goto(`/play/${gameId}`);
    await expect(page).toHaveURL(`/games/${gameId}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Linked Game");
    // The address was replaced, so that the way back does not lead there again.
    await page.goBack();
    await expect(page).not.toHaveURL(new RegExp(gameId));
    expect(platform.charges()).toBe(0);
    expect(server.connections()).toBe(0);
  } finally {
    await publish(change({ state: "hidden" }));
  }
});

// [test:game-integration/fr-003-loading#1]
test("The visitor sees that the game is loading and that nothing is charged yet", async ({
  page,
}) => {
  const { platform, server } = await preparePlayer(page);
  await openWithChoice(page);
  await expect(gameIn(page).getByRole("button", { name: "Be ready" })).toBeVisible();
  await expect(status(page)).toHaveText("The game is loading. Nothing is charged yet.");
  expect(platform.charges()).toBe(0);
  expect(server.connections()).toBe(0);

  await beReady(page);
  await expect(status(page)).toHaveText("You are playing. The result counts.");
  expect(platform.charges()).toBe(1);

  // The same choice is not charged again, and the platform still has the open session.
  await page.reload();
  await beReady(page);
  expect(platform.charges()).toBe(1);
});

test("A refused start says why, and can be tried again", async ({ page }) => {
  const { platform } = await preparePlayer(page);
  let isFull = true;
  await page.route("**/api/v1/game-sessions", async (route) => {
    if (!isFull) return route.fallback();
    const error = { code: "arena_full", message: "Full", requestId: "request-1" };
    return route.fulfill({ status: 409, json: { error } });
  });
  await openWithChoice(page);
  await press(page, "Be ready");
  await expect(page.getByRole("heading", { name: "The game did not begin" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Every seat is taken");
  await expect(page.locator("iframe")).toBeVisible();

  isFull = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(status(page)).toHaveText("You are playing. The result counts.");
  expect(platform.charges()).toBe(1);
});

/** The end of a session that the platform has settled. */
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
      payout: 25,
      returned: 0,
    },
    effects: {
      loyalty: { stitches: 1 },
      progression: { xp: 12, boosted: false, activeDayXp: 0, levels: [] },
      tournament: null,
    },
  };
}

// [test:game-integration/fr-007-result#1]
test("The player sees the result and what it is worth, outside of the frame", async ({ page }) => {
  const { platform } = await openPaidSession(page);
  await press(page, "Leave the session");
  const result = page.locator("section", {
    has: page.getByRole("heading", { name: "Your result" }),
  });
  await expect(result).toContainText("You left the game before its end.");
  await expect(result).toContainText("Score120");
  await expect(result).toContainText("Performance300 of 1,000");
  await expect(result).toContainText("The beads are being counted…");

  if (platform.session === undefined) throw new Error("Nothing was charged");
  platform.session = settle(platform.session);
  await expect(result).toContainText("Won25 beads");
  await expect(result).toContainText("Paid10 beads");
  await expect(result).not.toContainText("being counted");
});

// [test:game-integration/fr-007-refund#1]
test.describe("The Game Server is lost", () => {
  test.beforeEach(({ page }) => page.clock.install());

  test("and the refund arrives after 75 seconds", async ({ page }) => {
    const { platform, server } = await openPaidSession(page);
    await server.bye("failed");
    const main = page.getByRole("main");
    await expect(main).toContainText("The game stopped because of a fault.");
    await page.clock.runFor(74_000);
    await expect(main).toContainText("The beads are being counted…");

    if (platform.session === undefined) throw new Error("Nothing was charged");
    const refund = { reason: "lease_expired", amount: 10 } as const;
    platform.session = { ...platform.session, state: "refunded", refund };
    await page.clock.runFor(6000);
    await expect(main).toContainText("Your 10 beads came back.");
  });

  test("and the value is in the history if it takes longer than 90 seconds", async ({ page }) => {
    const { server } = await openPaidSession(page);
    await server.bye("failed");
    const main = page.getByRole("main");
    await expect(main).toContainText("The beads are being counted…");
    await page.clock.runFor(85_000);
    await expect(main).toContainText("The beads are being counted…");
    await page.clock.runFor(6000);
    await expect(main).toContainText("You will find the value in your history.");
  });
});

// [test:game-integration/fr-009#1]
test.describe("The player leaves a paid session and is asked first", () => {
  test("with the control of the page", async ({ page }) => {
    const { server } = await openPaidSession(page);
    await leave(page).click();
    await expect(question(page)).toContainText("The session ends with its present score.");
    await question(page).getByRole("button", { name: "Keep playing" }).click();
    await expect(question(page)).toBeHidden();
    await press(page, "Send a command");
    await server.waitFor("command");

    await leave(page).click();
    await question(page).getByRole("button", { name: "End the session" }).click();
    await server.waitFor("exit");
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Your result" })).toBeFocused();
    await expect(page.getByRole("main")).toContainText("Score120");
  });

  test("with a link of the platform", async ({ page }) => {
    const { server } = await openPaidSession(page);
    await page.getByRole("link", { name: "Knit Arcade" }).click();
    await page.keyboard.press("Escape");
    await expect(question(page)).toBeHidden();
    await expect(page).toHaveURL(`/play/${PLAYABLE}`);

    await page.getByRole("link", { name: "Knit Arcade" }).click();
    await question(page).getByRole("button", { name: "End the session" }).click();
    await server.waitFor("exit");
    await expect(page).toHaveURL("/");
  });

  test("by the browser when the tab is closed", async ({ page }) => {
    await openPaidSession(page);
    const warning = page.waitForEvent("dialog");
    await page.close({ runBeforeUnload: true });
    expect((await warning).type()).toBe("beforeunload");
    await (await warning).dismiss();
    await expect(status(page)).toHaveText("You are playing. The result counts.");
  });

  test("but not before a session runs, and not in a demo", async ({ page }) => {
    const { platform } = await preparePlayer(page);
    await openWithChoice(page);
    await expect(gameIn(page).getByRole("button", { name: "Be ready" })).toBeVisible();
    await leave(page).click();
    await expect(page.getByRole("heading", { name: "The game is closed" })).toBeVisible();
    expect(platform.charges()).toBe(0);

    await openWithChoice(page, { mode: "demo" });
    await beReady(page);
    await leave(page).click();
    await expect(page.getByRole("heading", { name: "Your result" })).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);
  });
});

// [test:game-integration/fr-008-takeover#1]
test("The same session is opened in another tab", async ({ page, context }) => {
  const first = await openPaidSession(page);
  const open = first.platform.session;
  if (open === undefined) throw new Error("Nothing was charged");

  const other = await context.newPage();
  const platform = await standInForPlatform(other, { ...open, state: "active" });
  const server = await standInForGameServer(other);
  await other.goto(`/play/${PLAYABLE}`);
  await beReady(other);
  expect(server.received).toMatchObject([{ type: "hello", mode: "paid", ticket: "ticket-again" }]);
  expect(platform.charges()).toBe(0);

  await first.server.bye("replaced");
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "The game goes on elsewhere" })).toBeVisible();
  await expect(status(other)).toHaveText("You are playing. The result counts.");
});

test("An open session goes on with the version that was charged, or says that it cannot", async ({
  page,
}) => {
  const session = paidSession(PLAYABLE, { state: "active", manifest: null });
  const { platform, server } = await preparePlayer(page, session);
  await openWithChoice(page);
  await expect(
    page.getByRole("heading", { name: "This session cannot be opened again" }),
  ).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(server.connections()).toBe(0);
  expect(platform.charges()).toBe(0);
});

import { COUNTER, PLAY } from "@knit-arcade/browser/addresses";
import { startCounterServers } from "@knit-arcade/browser/counter/servers";
import { createGame, publish } from "@knit-arcade/browser/games";
import { createNetwork, expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { open } from "@knit-arcade/browser/shell";
import type { Browser, Page } from "@playwright/test";

const LIMIT_MS = 3000;
/** As many as the platform lets one player start within a minute. */
const SESSIONS_EACH = 10;

// The tests share the servers and the game.
test.describe.configure({ mode: "serial" });

let gameId: string;
let change: ReturnType<typeof createGame>;
let servers: Awaited<ReturnType<typeof startCounterServers>>;
test.beforeAll(async () => {
  gameId = `paid-counter-${test.info().project.name}`;
  change = createGame(gameId, "Paid Counter", {
    entryUrl: `${COUNTER}/`,
    capabilities: ["play"],
    module: { id: gameId, major: 1 },
    maxScore: 100,
  });
  servers = await startCounterServers("paid");
  await publish(change());
});
test.afterAll(async () => {
  await servers[Symbol.asyncDispose]();
  await publish(change({ state: "hidden" }));
});

/** Pays 50 beads for a game and wins it with the highest performance. */
async function win(page: Page): Promise<void> {
  await open(page, `/games/${gameId}`);
  await page.getByRole("radio", { name: /50/ }).check();
  await page.getByRole("button", { name: "Play with this stake" }).click();
  const game = page.frameLocator('iframe[title="Paid Counter"]');
  await expect(game.locator("#state")).toHaveText("Count: 0");
  for (let count = 10; count < 100; count += 10) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one click after the other
    await game.getByRole("button", { name: "Add 10" }).click();
    // oxlint-disable-next-line eslint/no-await-in-loop -- one click after the other
    await expect(game.locator("#state")).toHaveText(`Count: ${count}`);
  }
  await game.getByRole("button", { name: "Add 10" }).click();
  await expect(page.getByRole("main")).toContainText("Won75 beads");
}

// [test:daily-quests/fr-018#1]
test("A completed quest is named and announced with the result of the session", async ({
  page,
}) => {
  await registerPlayer(page);
  await win(page);
  const completed = page
    .getByRole("main")
    .locator('[aria-live="polite"]', { hasText: "Quest completed" });
  // The limit is 10 seconds from the settlement, which was a moment ago.
  await expect(completed.getByText(/^Quest completed: /)).toHaveText(
    [
      "Quest completed: Collect a performance of 1,000 in all games together",
      "Quest completed: Reach a performance of 500 in one game of your choice",
    ],
    { timeout: 9000 },
  );
  await expect(completed).toContainText("You received 90 stitches and 50 XP.");
  await expect(completed).toContainText("You received 150 stitches and 50 XP.");
  // The page never loaded again, and its header knows the rewards, whatever else the same win brought.
  await expect(async () => {
    const { stitches } = await (await page.request.get("/api/v1/wallet")).json();
    expect(stitches).toBeGreaterThanOrEqual(90 + 150);
    const shown = `${Number(stitches).toLocaleString("en")} stitches`;
    await expect(page.getByRole("banner")).toContainText(shown, { timeout: 500 });
  }).toPass({ timeout: 5000 });
  await open(page, "/rewards");
  await expect(page.getByRole("region", { name: "Daily quests" })).toContainText("1 of 2");
});

const news = (page: Page) =>
  page.getByRole("main").locator("[aria-live]").filter({ hasText: "Steady Hands" });

// [test:achievements/fr-016#1]
test("A player wins a paid game, and the result names the payout and each new tier", async ({
  page,
}) => {
  await registerPlayer(page);
  await win(page);
  // The highest performance reaches all tiers at once.
  await expect(news(page)).toBeVisible({ timeout: 10_000 });
  await expect(news(page)).toContainText("Bronze in Steady Hands!100 stitches, 100 XP");
  await expect(news(page)).toContainText("Silver in Steady Hands!300 stitches, 250 XP");
  await expect(news(page)).toContainText(
    "Gold in Steady Hands!1,000 stitches, stitch booster for 24 hours, 500 XP",
  );
  await expect(news(page)).toHaveAttribute("aria-live", "polite");
  await expect(page.getByText("Gold in Steady Hands!")).toHaveCount(1);
  // The payout, and 50 beads for each of the three levels that the XP reached.
  await expect(page.getByRole("banner")).toContainText("1,175 beads");
  await open(page, "/wallet");
  await expect(page.getByRole("region", { name: "Your balance" })).toContainText("1,175");
  await open(page, "/rewards");
  await expect(page.getByRole("region", { name: "Achievements" })).toContainText(
    "All three tiers are yours.",
  );
});

// [test:achievements/fr-016-late#1]
test(
  "The settlement is processed 12 seconds after it was stored",
  { tag: "@desktop" },
  async ({ page }) => {
    let questions = 0;
    // For as long as the page asks, the platform does not know of any tier.
    await page.route("**/api/v1/achievements?gameSessionId=*", (route) => {
      questions += 1;
      return route.fulfill({ json: { achievements: [] } });
    });
    await registerPlayer(page);
    await win(page);
    await expect.poll(() => questions, { timeout: 12_000 }).toBe(5);
    await page.unroute("**/api/v1/achievements?gameSessionId=*");
    // Nobody asks any more, so the page never says anything about it.
    const late = page.waitForRequest(/gameSessionId=/, { timeout: 4000 }).then(
      () => "asked",
      () => "quiet",
    );
    expect(await late).toBe("quiet");
    await expect(page.getByRole("main")).toContainText("Won75 beads");
    await expect(page.getByRole("main")).not.toContainText("Steady Hands");
    await open(page, "/rewards");
    await expect(page.getByRole("region", { name: "Achievements" })).toContainText(
      "All three tiers are yours.",
    );
  },
);

/** Plays one session as the page of a player does, and returns the milliseconds from its end to the settled result. */
async function measure(page: Page): Promise<number> {
  return page.evaluate(
    async ({ game, play }) => {
      const start = await fetch("/api/v1/game-sessions", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
        body: JSON.stringify({ gameId: game, stake: 10, tournamentId: null }),
      });
      if (!start.ok) throw new Error(`The start was answered with ${start.status}`);
      const { session, ticket } = await start.json();
      const ended = Promise.withResolvers<number>();
      const socket = new WebSocket(`${play}/v1/play`);
      socket.addEventListener("open", () =>
        socket.send(
          JSON.stringify({
            type: "hello",
            gameId: game,
            clientVersion: "1.0.0",
            mode: "paid",
            ticket,
          }),
        ),
      );
      socket.addEventListener("message", ({ data }) => {
        const { type, reason } = JSON.parse(String(data));
        if (type === "welcome") {
          socket.send(JSON.stringify({ type: "command", seq: 1, body: { kind: "win" } }));
        }
        if (type === "ended") ended.resolve(performance.now());
        if (type === "bye") ended.reject(new Error(`The Game Server said ${reason}`));
      });
      const endedAt = await ended.promise;
      socket.close();
      // The steps in which the page asks.
      for (;;) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- one question after the other
        const answer = await fetch(`/api/v1/game-sessions/${session.id}`);
        // oxlint-disable-next-line eslint/no-await-in-loop -- one question after the other
        const { state, result } = await answer.json();
        if (state === "settled" && result !== null) return performance.now() - endedAt;
        // oxlint-disable-next-line eslint/no-await-in-loop, no-promise-executor-return -- the pause between two questions
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    },
    { game: gameId, play: PLAY },
  );
}

/** Returns the times of 10 sessions for each player, one after the other, so that the machine is not measured. */
async function measureSessions(browser: Browser, players: number): Promise<number[]> {
  const times: number[] = [];
  for (let player = 0; player < players; player += 1) {
    // oxlint-disable eslint/no-await-in-loop -- one player after the other
    const context = await browser.newContext({ extraHTTPHeaders: createNetwork() });
    const page = await context.newPage();
    await registerPlayer(page);
    for (let count = 0; count < SESSIONS_EACH; count += 1) times.push(await measure(page));
    await context.close();
    // oxlint-enable eslint/no-await-in-loop
  }
  return times;
}

const countInTime = (times: readonly number[]): number =>
  times.filter((time) => time <= LIMIT_MS).length;

// [test:game-sessions/sc-003#2]
test("The settled result appears within 3 seconds", { tag: "@desktop" }, async ({ browser }) => {
  const times = await measureSessions(browser, 1);
  expect(times).toHaveLength(SESSIONS_EACH);
  // One slow session of ten is still possible if 95 of 100 are fast. The manual run counts 100.
  expect(countInTime(times)).toBeGreaterThanOrEqual(SESSIONS_EACH - 1);
});

test("and in 95 of 100 sessions", { tag: "@manual" }, async ({ browser }) => {
  test.setTimeout(300_000);
  const times = await measureSessions(browser, 10);
  expect(times).toHaveLength(100);
  expect(countInTime(times)).toBeGreaterThanOrEqual(95);
});

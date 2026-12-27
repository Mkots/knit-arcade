import type { Page } from "@playwright/test";

import { COUNTER, PLAY } from "./addresses.ts";
import { startCounterServers } from "./counter/servers.ts";
import { createGame, publish } from "./games.ts";
import { createNetwork, expect, registerPlayer, test } from "./player.ts";
import { open } from "./shell.ts";

const LIMIT_MS = 3000;
const PLAYERS = 10;
/** As many as the platform lets one player start within a minute. */
const SESSIONS_EACH = 10;

// Both tests share the servers and the game.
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

test("A player pays for a game, wins, and sees the payout", async ({ page }) => {
  await registerPlayer(page);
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
  await open(page, "/wallet");
  await expect(page.getByRole("region", { name: "Your balance" })).toContainText("1,025");
});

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

// [test:game-sessions/sc-003#1]
test("The settled result appears within 3 seconds in 95 of 100 sessions", async ({ browser }) => {
  test.setTimeout(300_000);
  const times: number[] = [];
  for (let player = 0; player < PLAYERS; player += 1) {
    // oxlint-disable eslint/no-await-in-loop -- one player after the other, so that the machine is not measured
    const context = await browser.newContext({ extraHTTPHeaders: createNetwork() });
    const page = await context.newPage();
    await registerPlayer(page);
    for (let count = 0; count < SESSIONS_EACH; count += 1) times.push(await measure(page));
    await context.close();
    // oxlint-enable eslint/no-await-in-loop
  }
  expect(times).toHaveLength(100);
  expect(times.filter((time) => time <= LIMIT_MS).length).toBeGreaterThanOrEqual(95);
});

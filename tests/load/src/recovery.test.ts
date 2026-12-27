import { setTimeout as sleep } from "node:timers/promises";

import { createDatabase } from "@knit-arcade/database";
import { afterAll, beforeAll, expect, it } from "vitest";

import { reconcile } from "./reconcile.ts";
import { watchClosing } from "./recovery.ts";
import { type SmallRun, startSmallRun } from "./small-run.ts";

const CLOSED_WITHIN_MS = 150_000;
const PLAYS_AGAIN_WITHIN_MS = 30_000;
const ALL_PLAY_WITHIN_MS = 300_000;

// One run for both tests, because the leases need their time.
let run: SmallRun;
beforeAll(async () => {
  run = await startSmallRun();
}, 60_000);
afterAll(() => run[Symbol.asyncDispose](), 60_000);

// [test:platform-quality/fr-010#1]
it("After the Game Server was killed, all sessions are closed and play goes on", async () => {
  const { ask, gameServer, players, population } = run;
  const [idle] = players;
  if (idle === undefined) throw new Error("There is no player");
  await sleep(3000);
  // Three start at the same moment, as in a burst.
  await population.hold(players.slice(0, 3));
  population.release();
  await sleep(1000);
  await population.hold([idle]);
  await sleep(3000);
  const open = population.sessions.filter(({ session }) => session.settledAt === undefined);
  expect(open.length).toBeGreaterThan(0);

  const killedAt = performance.now();
  await gameServer.kill();
  const closing = watchClosing(open, { ask, limitMs: CLOSED_WITHIN_MS });
  await sleep(1000);
  await gameServer.start();
  const readyAt = performance.now();
  population.release();
  await expect
    .poll(
      () =>
        population.sessions.some(
          ({ player, session }) =>
            player === idle && session.chargedAt >= readyAt && session.startedAt !== undefined,
        ),
      { timeout: PLAYS_AGAIN_WITHIN_MS },
    )
    .toBe(true);

  const closed = await closing;
  expect(closed.filter(({ closedAfterMs }) => closedAfterMs === undefined)).toEqual([]);
  // Everybody plays again, also whoever had an open session. Who was charged while the server was down waits longest:
  // a session that never started is refunded 120 seconds after its charge.
  const closedAt = performance.now();
  await expect
    .poll(
      () =>
        players.every((player) =>
          population.sessions.some(
            (owned) =>
              owned.player === player &&
              owned.session.chargedAt >= closedAt &&
              owned.session.settledAt !== undefined,
          ),
        ),
      { timeout: ALL_PLAY_WITHIN_MS - (closedAt - killedAt), interval: 500 },
    )
    .toBe(true);
}, 360_000);

// [test:platform-quality/sc-001#1]
it("After a load run with burst and kill, sessions, ledger and balances agree", async () => {
  await run.population.stop();
  await using database = createDatabase({ url: run.databaseUrl, onError: () => {} });
  expect(await reconcile(database)).toEqual([]);
  const sessions = await database
    .selectFrom("platform.game_session")
    .select(["id", "state"])
    .execute();
  expect(new Set(sessions.map(({ state }) => state))).toEqual(new Set(["settled", "refunded"]));
  expect(sessions.map(({ id }) => id).toSorted()).toEqual(
    run.population.sessions.map(({ session }) => session.id).toSorted(),
  );
}, 60_000);

import { setTimeout as sleep } from "node:timers/promises";

import { createDatabase } from "@knit-arcade/database";
import { expect, it } from "vitest";

import { reconcile } from "./reconcile.ts";
import { watchClosing } from "./recovery.ts";
import { startSmallRun } from "./small-run.ts";

const CLOSED_WITHIN_MS = 150_000;
const PLAYS_AGAIN_WITHIN_MS = 30_000;

it("After the Game Server was killed, all sessions are closed and play goes on", async () => {
  await using run = await startSmallRun();
  const { ask, gameServer, players, population } = run;
  const [idle] = players;
  if (idle === undefined) throw new Error("There is no player");
  await sleep(3000);
  await population.hold([idle]);
  await sleep(3000);
  const open = population.sessions.filter(({ session }) => session.settledAt === undefined);
  expect(open.length).toBeGreaterThan(0);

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
  // Everybody plays again, also whoever had an open session.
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
      { timeout: 60_000, interval: 500 },
    )
    .toBe(true);
  await population.stop();

  await using database = createDatabase({ url: run.databaseUrl, onError: () => {} });
  expect(await reconcile(database)).toEqual([]);
}, 330_000);

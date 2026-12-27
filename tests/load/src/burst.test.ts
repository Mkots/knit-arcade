import { setTimeout as sleep } from "node:timers/promises";

import { createDatabase } from "@knit-arcade/database";
import { expect, it } from "vitest";

import { reconcile } from "./reconcile.ts";
import { startSmallRun } from "./small-run.ts";

const FIRST_STATE_MS = 3000;

// [test:platform-quality/fr-009#1]
it("All players of a burst are charged once and get their first state", async () => {
  await using run = await startSmallRun();
  const { players, population } = run;
  const waiting = players.slice(0, 3);
  await sleep(3000);
  await population.hold(waiting);
  const before = population.sessions.length;
  const heldFor = 3000;
  await sleep(heldFor);
  // The others play on, and nobody of the burst does.
  expect(population.sessions.slice(before).some(({ player }) => waiting.includes(player))).toBe(
    false,
  );

  const releasedAt = performance.now();
  population.release();
  await sleep(FIRST_STATE_MS);
  const burst = population.sessions.filter(
    ({ player, session }) => waiting.includes(player) && session.chargedAt >= releasedAt,
  );
  expect(burst).toHaveLength(waiting.length);
  expect(new Set(burst.map(({ player }) => player)).size).toBe(waiting.length);
  for (const { session } of burst) {
    expect(session.chargedAt - releasedAt).toBeLessThan(1000);
    expect((session.startedAt ?? Infinity) - releasedAt).toBeLessThan(FIRST_STATE_MS);
  }

  await population.stop();
  await using database = createDatabase({ url: run.databaseUrl, onError: () => {} });
  expect(await reconcile(database)).toEqual([]);
}, 120_000);

import { setTimeout as sleep } from "node:timers/promises";

import { createDatabase } from "@knit-arcade/database";
import { expect, it } from "vitest";

import { GAMES } from "./games.ts";
import type { Measure } from "./limits.ts";
import { reconcile } from "./reconcile.ts";
import { countCodes } from "./samples.ts";
import { PAUSE_MS, startSmallRun, VISIT_EVERY_MS } from "./small-run.ts";

const DURATION_MS = 30_000;

// [test:platform-quality/fr-006#1]
it("The players of a small load run play all three games to their end through the interfaces of a browser", async () => {
  await using run = await startSmallRun();
  const { players, population, samples } = run;
  await sleep(DURATION_MS);
  await population.stop();

  expect(countCodes(samples, "failed")).toEqual({});
  const answered = (measure: Measure) =>
    samples.filter((sample) => sample.measure === measure && sample.outcome === "answered").length;
  for (const player of players) {
    const own = population.sessions.filter((owned) => owned.player === player);
    // Each session was settled, and the player waited before the next one.
    expect(own.length).toBeGreaterThan(1);
    for (const [index, { session }] of own.entries()) {
      expect(session.settledAt).toBeDefined();
      const next = own[index + 1];
      if (next === undefined) continue;
      const waited = next.session.chargedAt - (session.settledAt ?? 0);
      expect(waited).toBeGreaterThanOrEqual(PAUSE_MS.min - 5);
      expect(waited).toBeLessThan(PAUSE_MS.max + 1000);
    }
  }
  expect(new Set(population.sessions.map(({ player }) => player.game.gameId))).toEqual(
    new Set(GAMES.map(({ gameId }) => gameId)),
  );
  // Ten visitors send one request each in this time, half of them for pages.
  const visits = (10 * DURATION_MS) / VISIT_EVERY_MS / 2;
  expect(Math.abs(answered("page") - visits)).toBeLessThanOrEqual(5);
  expect(Math.abs(answered("data") - visits)).toBeLessThanOrEqual(5);
  expect(answered("command")).toBeGreaterThan(100);

  await using database = createDatabase({ url: run.databaseUrl, onError: () => {} });
  expect(await reconcile(database)).toEqual([]);
}, 120_000);

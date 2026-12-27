import { randomBytes } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

import { createDatabase } from "@knit-arcade/database";
import { expect, it, vi } from "vitest";

import { GAMES } from "./games.ts";
import { readBeads } from "./overload.ts";
import { startPopulation } from "./population.ts";
import { registerPlayers } from "./prepare.ts";
import { reconcile } from "./reconcile.ts";
import { watchClosing } from "./recovery.ts";
import { createAsk } from "./requests.ts";
import { SMALL, startSmallEnvironment } from "./small-environment.ts";

const PLAYERS = 10;
const CLOSED_WITHIN_MS = 150_000;

// [test:platform-quality/fr-010-charged#1]
it("The Game Server is killed 2 seconds after 10 stakes were charged", async () => {
  await using environment = await startSmallEnvironment();
  const { web, gameServer } = SMALL;
  const ask = createAsk(web);
  const cookies = await registerPlayers(web, PLAYERS);
  const players = cookies.flatMap((cookie, index) => {
    const game = GAMES[index % GAMES.length];
    return game === undefined ? [] : [{ cookie, game }];
  });
  const readAll = () => Promise.all(cookies.map((cookie) => readBeads(ask, cookie)));
  const before = await readAll();

  const killed = Promise.withResolvers<void>();
  const population = startPopulation({
    players,
    rampMs: 0,
    // Nobody starts a second session.
    choosePauseMs: () => 2 * CLOSED_WITHIN_MS,
    dependencies: {
      web,
      gameServer,
      ask,
      createSeed: () => randomBytes(16).toString("hex"),
      recorder: { record: () => {}, delay: () => {} },
      beforeConnection: () => killed.promise,
    },
  });
  await vi.waitFor(() => expect(population.sessions).toHaveLength(PLAYERS), { timeout: 10_000 });
  await sleep(2000);
  await environment.gameServer.kill();
  killed.resolve();
  const charged = await readAll();
  expect(charged).toEqual(before.map((beads) => beads - 10));

  await sleep(1000);
  await environment.gameServer.start();
  const closed = await watchClosing(population.sessions, { ask, limitMs: CLOSED_WITHIN_MS });
  // Nobody ever played, so everybody gets the stake back.
  expect(closed.map(({ state }) => state)).toEqual(players.map(() => "refunded"));
  expect(await readAll()).toEqual(before);
  await population.stop();
  await using database = createDatabase({ url: environment.databaseUrl, onError: () => {} });
  expect(await reconcile(database)).toEqual([]);
}, 240_000);

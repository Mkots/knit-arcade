import { randomBytes } from "node:crypto";

import { createDatabase } from "@knit-arcade/database";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { GAMES } from "./games.ts";
import { openDemo, readBeads } from "./overload.ts";
import type { Player } from "./player.ts";
import { type Population, startPopulation } from "./population.ts";
import { registerPlayers } from "./prepare.ts";
import { reconcile } from "./reconcile.ts";
import { type Ask, createAsk } from "./requests.ts";
import { countCodes, type Sample } from "./samples.ts";
import { SMALL, startSmallEnvironment } from "./small-environment.ts";

const PLAYERS = 130;
const PAID_LIMIT = 120;
const DEMO_LIMIT = 30;
const REFUSED_WITHIN_MS = 1000;
const RETRY_MS = 10_000;
/** In a full run, 30 more players come in this time. Here all of them do. */
const ARRIVAL_MS = 10_000;
/** Its players send the fewest commands, so this computer carries 120 of them. */
const game = GAMES.find(({ gameId }) => gameId === "memory-grid");

// One crowd for both tests, because it takes long to gather.
const stack = new AsyncDisposableStack();
const samples: Sample[] = [];
/** Without the commands that the rules of the game refuse. */
const refusedStarts = (): Sample[] =>
  samples.filter(({ measure, outcome }) => measure === "start" && outcome === "refused");
let databaseUrl: string;
let ask: Ask;
let players: Player[];
let beadsBefore: number[];
let population: Population;

beforeAll(async () => {
  if (game === undefined) throw new Error("The game is missing");
  ({ databaseUrl } = stack.use(await startSmallEnvironment()));
  ask = createAsk(SMALL.web);
  const cookies = await registerPlayers(SMALL.web, PLAYERS);
  players = cookies.map((cookie) => ({ cookie, game }));
  beadsBefore = await Promise.all(cookies.map((cookie) => readBeads(ask, cookie)));
  population = startPopulation({
    players,
    rampMs: ARRIVAL_MS,
    choosePauseMs: () => RETRY_MS,
    dependencies: {
      web: SMALL.web,
      gameServer: SMALL.gameServer,
      ask,
      createSeed: () => randomBytes(16).toString("hex"),
      recorder: { record: (sample) => void samples.push(sample), delay: () => {} },
    },
  });
  stack.defer(() => population.stop());
  await vi.waitFor(
    () => {
      const started = population.sessions.filter(({ session }) => session.startedAt !== undefined);
      if (started.length + refusedStarts().length < PLAYERS)
        throw new Error("Not everybody has asked yet");
    },
    { timeout: 30_000 },
  );
}, 180_000);

afterAll(() => stack.disposeAsync(), 60_000);

// [test:platform-quality/fr-021#1]
it("130 players want a paid session, and those above the limit are refused without a charge", async () => {
  const refusals = refusedStarts();
  expect(population.sessions).toHaveLength(PAID_LIMIT);
  expect(countCodes(refusals, "refused")).toEqual({ arena_full: PLAYERS - PAID_LIMIT });
  expect(countCodes(samples, "failed")).toEqual({});
  for (const { ms } of refusals) expect(ms).toBeLessThan(REFUSED_WITHIN_MS);

  const playing = new Set(population.sessions.map(({ player }) => player));
  const refused = players.flatMap((player, index) =>
    playing.has(player) ? [] : [{ player, index }],
  );
  expect(refused).toHaveLength(PLAYERS - PAID_LIMIT);
  const beads = await Promise.all(refused.map(({ player }) => readBeads(ask, player.cookie)));
  expect(beads).toEqual(refused.map(({ index }) => beadsBefore[index]));
});

// [test:platform-quality/fr-021-demo#1]
it("A 31st demo asks for a place while 120 paid sessions run", async () => {
  if (game === undefined) throw new Error("The game is missing");
  const { web, gameServer } = SMALL;
  const isOpen = () =>
    population.sessions.filter(({ session }) => session.endedAt === undefined).length;
  expect(isOpen()).toBe(PAID_LIMIT);
  const demos = await Promise.all(
    Array.from({ length: DEMO_LIMIT }, (_, guest) => openDemo({ web, gameServer, guest, game })),
  );
  const late = await openDemo({ web, gameServer, guest: DEMO_LIMIT, game });
  expect(demos.filter(({ refused }) => refused !== undefined)).toEqual([]);
  expect(["demo_limit", "server_full"]).toContain(late.refused);
  expect(late.ms).toBeLessThan(REFUSED_WITHIN_MS);
  // Nobody lost a session because of the crowd.
  expect(isOpen()).toBe(PAID_LIMIT);
  for (const { connection } of demos) connection.cut();

  await population.stop();
  expect(countCodes(samples, "failed")).toEqual({});
  await using database = createDatabase({ url: databaseUrl, onError: () => {} });
  expect(await reconcile(database)).toEqual([]);
}, 60_000);

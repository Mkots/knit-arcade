import type { GameSession } from "@knit-arcade/contracts";
import { startWithGameServer } from "@knit-arcade/integration-tests/real-server";
import { afterAll, beforeAll, expect, it } from "vitest";

import type { OwnedSession } from "./population.ts";
import { reconcile } from "./reconcile.ts";
import { watchClosing } from "./recovery.ts";
import type { Ask } from "./requests.ts";
import { first } from "./stand-ins.ts";

const SECOND = 1000;
/** Within this time after the kill, every session has to be closed. */
const CLOSED_WITHIN_MS = 150 * SECOND;
const CHARGED = 10;
const PLAYING = 3;

/**
 * The real rules, ledger and Game Server. Only the clock of the platform is set, so nobody waits for the leases. The campaigns
 * next to this file and the full load run do.
 */
let real: Awaited<ReturnType<typeof startWithGameServer>>;
let ask: Ask;
beforeAll(async () => {
  real = await startWithGameServer();
  ask = async ({ path, schema, cookie = "" }) => {
    const at = performance.now();
    const { body } = await real.platform.request("GET", `/v1${path}`, { player: cookie });
    return { outcome: "answered", value: schema.parse(body), at, ms: performance.now() - at };
  };
}, 60_000);
afterAll(() => real[Symbol.asyncDispose](), 60_000);

/** As the load test remembers a session, with the name of the player in place of a cookie. */
const own = (player: string, id: string): OwnedSession => ({
  player: { ...first, cookie: player },
  session: { id, chargedAt: 0 },
});
const readBeads = async (players: readonly string[]): Promise<number[]> => {
  const balances = await Promise.all(players.map((player) => real.platform.balances(player)));
  return balances.map(({ beads }) => beads);
};
const createPlayers = (count: number): Promise<string[]> =>
  Promise.all(Array.from({ length: count }, () => real.platform.createPlayer()));
/** Until this moment, the platform may take its time. */
const passLimit = (): Promise<unknown> => real.platform.passTime(CLOSED_WITHIN_MS);
const readStates = (sessions: readonly OwnedSession[]): Promise<GameSession["state"][]> =>
  Promise.all(
    sessions.map(async ({ player, session }) => {
      const { state } = await real.platform.readSession(player.cookie, session.id);
      return state;
    }),
  );

// [test:platform-quality/fr-010#1]
it("After the Game Server was killed, all sessions are closed and play goes on", async () => {
  const players = await createPlayers(PLAYING);
  const open: OwnedSession[] = [];
  for (const player of players) open.push(own(player, (await real.play(player)).id));
  const [waiting = ""] = await createPlayers(1);
  open.push(own(waiting, (await real.charge(waiting)).session.id));

  await real.kill();
  // Without a sign of life they stay open, and whoever watches them says so.
  const early = await watchClosing(open, { ask, limitMs: 0 });
  expect(early.map(({ closedAfterMs }) => closedAfterMs)).toEqual(open.map(() => undefined));
  await real.restart();
  // Somebody without an open session plays before the others are free.
  const [idle = ""] = await createPlayers(1);
  await real.play(idle);
  expect(await readStates(open)).toEqual(["active", "active", "active", "charged"]);

  await passLimit();
  const closed = await watchClosing(open, { ask, limitMs: 0 });
  expect(closed.filter(({ closedAfterMs }) => closedAfterMs === undefined)).toEqual([]);
  for (const player of [...players, waiting]) await real.play(player);
}, 60_000);

// [test:platform-quality/fr-010-charged#1]
it("The Game Server is killed 2 seconds after 10 stakes were charged", async () => {
  await real.kill();
  await real.restart();
  const players = await createPlayers(CHARGED);
  const before = await readBeads(players);
  const charged: OwnedSession[] = [];
  for (const player of players) charged.push(own(player, (await real.charge(player)).session.id));
  expect(await readBeads(players)).toEqual(before.map((beads) => beads - 50));

  await real.platform.passTime(2 * SECOND);
  await real.kill();
  await passLimit();
  const closed = await watchClosing(charged, { ask, limitMs: 0 });
  // Nobody ever played, so everybody gets the stake back.
  expect(closed.map(({ state }) => state)).toEqual(players.map(() => "refunded"));
  expect(await readBeads(players)).toEqual(before);
}, 60_000);

// [test:platform-quality/sc-001#1]
it("After a load run with burst and kill, sessions, ledger and balances agree", async () => {
  const { platform } = real;
  await real.restart();
  const players = await createPlayers(CHARGED);
  // All of them start at the same moment, as in a burst.
  const burst = await Promise.all(players.map((player) => real.play(player)));
  expect(burst).toHaveLength(CHARGED);
  await real.kill();
  await passLimit();
  expect(await reconcile(platform.database)).toEqual([]);
  const sessions = await platform.database
    .selectFrom("platform.game_session")
    .select("state")
    .execute();
  expect(sessions.length).toBeGreaterThan(2 * CHARGED);
  expect(new Set(sessions.map(({ state }) => state))).toEqual(new Set(["refunded"]));
}, 60_000);

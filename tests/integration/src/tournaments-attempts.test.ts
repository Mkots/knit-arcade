import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { SECOND } from "./game-sessions/fixture.ts";
import { readCode, readDetails } from "./identity/start-identity.ts";
import { MEMORY, METEOR, startTournaments, type TestTournaments } from "./tournament-fixtures.ts";

let platform: TestTournaments;
beforeAll(async () => {
  platform = await startTournaments();
});
afterAll(() => platform[Symbol.asyncDispose]());

const beadsOf = async (player: string) => (await platform.balances(player)).beads;

async function openWithEntrant() {
  const id = await platform.open();
  const [player = ""] = await platform.createEntrants(id, 1);
  return { id, player };
}

const refusal = (reason: string) => ["tournament_not_available", { reason }];

async function askFor(player: string, change: object) {
  const answer = await platform.ask(player, change);
  return answer.status < 300 ? "started" : [readCode(answer), readDetails(answer)];
}

// [test:tournaments/fr-006#1]
describe("A player without an entry, or with another game, starts an attempt", () => {
  it("and is refused without a charge", async () => {
    const id = await platform.open({ gameIds: [METEOR] });
    const [player = ""] = await platform.createEntrants(id, 1);
    const other = await platform.createEligible();
    expect(await askFor(other, { tournamentId: id })).toEqual(refusal("not_entered"));
    expect(await askFor(player, { tournamentId: id, gameId: MEMORY })).toEqual(
      refusal("game_not_included"),
    );
    expect(await beadsOf(player)).toBe(900);
    expect(await beadsOf(other)).toBe(1000);
  });

  it("before and after the window, and after it was cancelled", async () => {
    const { id, player } = await openWithEntrant();
    await platform.play(player, id, 100, { stake: 100 });
    await platform.cancelTournament(id);
    expect(await askFor(player, { tournamentId: id })).toEqual(refusal("not_running"));

    const second = await openWithEntrant();
    await platform.moveToEnd(second.id);
    const change = { tournamentId: second.id };
    expect(await askFor(second.player, change)).toEqual(refusal("not_running"));
    await platform.module.close();
    expect(await askFor(second.player, change)).toEqual(refusal("not_running"));
  });

  it("but with an entry as often as they like, in each of the games and with any stake", async () => {
    const { id, player } = await openWithEntrant();
    for (const [gameId, stake] of [
      [METEOR, 10],
      [MEMORY, 100],
      [METEOR, 20],
      [METEOR, 50],
    ] as const) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one open session for each player
      await platform.play(player, id, 100, { gameId, stake });
    }
    expect(await platform.readPage(id, player)).toMatchObject({
      mine: { score: 400, attempts: 4 },
    });
  });

  it("and nobody else waits for a tournament that is being finalized", async () => {
    const { id, player } = await openWithEntrant();
    const other = await openWithEntrant();
    const release = await platform.holdTournament(id);
    const waiting = askFor(player, { tournamentId: id });
    await platform.untilWaiting(1);
    expect(await askFor(other.player, { tournamentId: other.id })).toBe("started");
    await release();
    expect(await waiting).toBe("started");
  });
});

// [test:tournaments/fr-006-extra#1]
it("Buy an extra attempt one second after the end", async () => {
  const { id, player } = await openWithEntrant();
  await platform.moveToEnd(id, -SECOND);
  const session = await platform.play(player, id, 700);
  platform.clock.moveBy(2 * SECOND);
  const before = await beadsOf(player);
  expect(await askFor(player, { extraAttemptOf: session })).toEqual(refusal("not_running"));
  expect(await beadsOf(player)).toBe(before);
  expect(await platform.readPage(id, player)).toMatchObject({ mine: { score: 700, attempts: 1 } });
  // The page offers a normal session instead.
  expect(await askFor(player, { tournamentId: null })).toBe("started");
});

// [test:tournaments/fr-006-race#1]
describe("Start an attempt in the instant in which the closing begins", () => {
  it("and the closing waits for one that came first", async () => {
    const { id, player } = await openWithEntrant();
    await platform.moveToEnd(id, -1);
    const releaseStarts = await platform.holdStarts();
    const starting = askFor(player, { tournamentId: id });
    await platform.untilWaiting(1);
    await releaseStarts();
    expect(await starting).toBe("started");
    platform.clock.moveBy(1);
    await platform.module.close();
    expect(await platform.readPage(id, player)).toMatchObject({ state: "closing" });
  });

  it("and one that waited until the end is refused before the charge", async () => {
    const { id, player } = await openWithEntrant();
    await platform.moveToEnd(id, -1);
    const releaseStarts = await platform.holdStarts();
    const starting = askFor(player, { tournamentId: id });
    await platform.untilWaiting(1);
    platform.clock.moveBy(1);
    const closing = platform.module.close();
    // The closing waits for the start that holds the tournament.
    await platform.untilWaiting(2);
    await releaseStarts();
    expect(await starting).toEqual(refusal("not_running"));
    await closing;
    expect(await beadsOf(player)).toBe(1000);
    expect(await platform.readPage(id)).toMatchObject({ state: "cancelled" });
  });
});

// [test:tournaments/fr-007#1]
describe("Settled, abandoned and continued attempts count once each", () => {
  it("with what the settlement says, also with a result of 0", async () => {
    const { id, player } = await openWithEntrant();
    const settled = await platform.play(player, id, 300);
    await platform.play(player, id, 0, { outcome: "abandoned" });
    const { id: continued, server } = await platform.begin(player, id);
    await server.askForOffer(1);
    expect((await platform.buyContinue(player, continued, 1)).status).toBeLessThan(300);
    await server.lease({ continuesApplied: 1 });
    await server.result({ performance: 610, continuesApplied: 1 });

    expect(await platform.readPage(id, player)).toMatchObject({
      mine: { score: 910, attempts: 3, place: 1, prizeBeads: null },
    });
    const effects = { tournament: { tournamentId: id, performance: 300 } };
    expect(await platform.readSession(player, settled)).toMatchObject({ effects });
  });

  it("but not a session of the same game without the tournament", async () => {
    const { id, player } = await openWithEntrant();
    const { session } = await platform.start(player, { gameId: METEOR, stake: 10 });
    const server = platform.createServer(session.id);
    await server.start();
    await server.result({ performance: 900 });
    expect(await platform.readPage(id, player)).toMatchObject({ mine: { score: 0, attempts: 0 } });
    expect(await platform.readSession(player, session.id)).toMatchObject({
      effects: { tournament: null },
    });
  });

  it("and a repeated result changes nothing", async () => {
    const { id, player } = await openWithEntrant();
    const { server } = await platform.begin(player, id);
    const resultId = "0199d2b0-7777-4000-8000-000000000007";
    await server.result({ performance: 400 }, resultId);
    await server.result({ performance: 400 }, resultId);
    expect(await platform.readPage(id, player)).toMatchObject({
      mine: { score: 400, attempts: 1 },
    });
  });
});

// [test:tournaments/fr-007-refund#1]
it("Settle 300, refund the second attempt, settle 400", async () => {
  const { id, player } = await openWithEntrant();
  await platform.play(player, id, 300);
  const { server } = await platform.begin(player, id);
  expect((await server.failure()).status).toBe(200);
  await platform.play(player, id, 400);
  // One that is cancelled before the game begins does not count either.
  const { session } = await platform.start(player, { tournamentId: id, stake: 10 });
  expect((await platform.cancel(player, session.id)).status).toBeLessThan(300);
  expect(await platform.readPage(id, player)).toMatchObject({ mine: { score: 700, attempts: 2 } });
});

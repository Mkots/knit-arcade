import { randomUUID } from "node:crypto";

import { createTournaments } from "@knit-arcade/api/tournaments";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { SECOND } from "./game-sessions/fixture.ts";
import { MEMORY, METEOR, startTournaments, type TestTournaments } from "./tournament-fixtures.ts";

const MINUTE = 60 * SECOND;

let platform: TestTournaments;
beforeAll(async () => {
  platform = await startTournaments();
});
afterAll(() => platform[Symbol.asyncDispose]());

const beadsOf = async (player: string) => (await platform.balances(player)).beads;

/** A tournament in which each player has settled one attempt, at its end. */
async function playToEnd(performances: readonly number[], entrants = performances.length) {
  const id = await platform.open();
  const players = await platform.createEntrants(id, entrants);
  for (const [index, performance] of performances.entries()) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
    await platform.play(players[index] ?? "", id, performance);
  }
  await platform.moveToEnd(id);
  const [a = "", b = "", c = "", d = ""] = players;
  return { id, players, a, b, c, d };
}

const stateOf = async (id: string) => (await platform.readPage(id)).state;

// [test:tournaments/fr-012#1]
describe("A tournament ends without an open attempt", () => {
  it("and is finalized without a person", async () => {
    const id = await platform.open();
    const players = await platform.createEntrants(id, 3);
    for (const player of players) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
      await platform.play(player, id, 500);
    }
    await platform.moveToEnd(id, -1);
    await platform.module.close();
    expect(await stateOf(id)).toBe("running");
    platform.clock.moveBy(1);
    expect(await stateOf(id)).toBe("closing");
    platform.module.start();
    try {
      await expect.poll(() => stateOf(id)).toBe("finalized");
    } finally {
      await platform.module.stop();
    }
    expect(await platform.readPage(id)).toMatchObject({
      poolBeads: 300,
      prizes: [150, 90, 60],
      standings: { provisional: false, places: [{ prizeBeads: 150 }, {}, {}] },
    });
    expect(platform.logs()).toContain("tournament finalized");
    // The log names nobody.
    const lines = platform.logs().split("\n");
    const about = lines.filter((line) => line.includes("tournament finalized")).join("\n");
    for (const player of players) expect(about).not.toContain(player);
  });

  it("and is reported 30 minutes after its end while an attempt is open", async () => {
    const id = await platform.open();
    const [player = ""] = await platform.createEntrants(id, 1);
    await platform.begin(player, id);
    const countReports = () =>
      platform
        .logs()
        .split("\n")
        .filter((line) => line.includes("tournament close overdue") && line.includes(id)).length;
    await platform.moveToEnd(id, 30 * MINUTE - 1);
    await platform.module.close();
    expect(countReports()).toBe(0);
    platform.clock.moveBy(1);
    await platform.module.close();
    platform.clock.moveBy(MINUTE);
    await platform.module.close();
    expect(countReports()).toBe(1);
    platform.clock.moveBy(29 * MINUTE);
    await platform.module.close();
    expect(countReports()).toBe(2);
    expect(await stateOf(id)).toBe("closing");
    await platform.passTime(20 * MINUTE);
    await platform.module.close();
    expect(await stateOf(id)).toBe("cancelled");
  });
});

// [test:tournaments/fr-012-late#1]
it("An attempt charged one second before the end is settled 14 minutes later", async () => {
  const id = await platform.open();
  const [first = "", ...others] = await platform.createEntrants(id, 3);
  for (const player of others) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
    await platform.play(player, id, 500);
  }
  await platform.moveToEnd(id, -SECOND);
  const { server } = await platform.begin(first, id);
  for (let minute = 0; minute < 14; minute += 1) {
    platform.clock.moveBy(MINUTE / 2);
    // oxlint-disable-next-line eslint/no-await-in-loop -- as the Game Server does
    await server.lease();
    platform.clock.moveBy(MINUTE / 2);
    // oxlint-disable-next-line eslint/no-await-in-loop -- as the Game Server does
    await server.lease();
    // oxlint-disable-next-line eslint/no-await-in-loop -- the loop looks again and again
    await platform.module.close();
  }
  expect(await platform.readPage(id)).toMatchObject({
    state: "closing",
    standings: { provisional: true },
  });
  expect((await server.result({ performance: 900 })).status).toBe(200);
  await platform.module.close();
  expect(await platform.readPage(id, first)).toMatchObject({
    state: "finalized",
    mine: { place: 1, score: 900, prizeBeads: 150 },
  });
});

// [test:tournaments/fr-013#1]
describe("The leader is blocked, and the next three get the prizes", () => {
  it("from a pool that still has the entry of the leader", async () => {
    const { id, a, b, c, d } = await playToEnd([900, 800, 700, 600]);
    await platform.block(a);
    const before = await beadsOf(b);
    await platform.module.close();
    expect(await platform.readResults(id)).toEqual([
      { accountId: b, place: 1, score: 800, attempts: 1, prize: 200 },
      { accountId: c, place: 2, score: 700, attempts: 1, prize: 120 },
      { accountId: d, place: 3, score: 600, attempts: 1, prize: 80 },
    ]);
    expect(await beadsOf(b)).toBe(before + 200);
    expect(await platform.readPool(id)).toBe(0);
  });

  it("as if the leader had deleted the account", async () => {
    const { id, a, b } = await playToEnd([900, 800, 700, 600]);
    await platform.deleteAccount(a);
    await platform.module.close();
    expect((await platform.readResults(id))[0]).toMatchObject({ accountId: b, place: 1 });
  });

  it("but a block that ended before takes nothing away", async () => {
    const { id, a } = await playToEnd([900, 800, 700]);
    await platform.block(a);
    platform.clock.moveBy(SECOND);
    await platform.unblock(a);
    await platform.module.close();
    expect((await platform.readResults(id))[0]).toMatchObject({ accountId: a, prize: 150 });
  });
});

// [test:tournaments/fr-015#1]
describe("The finalization is started twice at the same time", () => {
  it("and has its effect once", async () => {
    const { id, a } = await playToEnd([900, 800, 700]);
    const before = await beadsOf(a);
    const second = createTournaments(platform.tournamentOptions);
    await Promise.all([platform.module.close(), second.close(), platform.module.close()]);
    await platform.module.close();
    expect(await beadsOf(a)).toBe(before + 150);
    expect(await platform.readPayouts(id)).toHaveLength(3);
    expect(await platform.readReports(id)).toHaveLength(1);
  });

  it("and nothing changes the places afterwards", async () => {
    const { id, a, players, c } = await playToEnd([900, 800, 700]);
    await platform.module.close();
    const results = await platform.readResults(id);
    await platform.block(a);
    await platform.deleteAccount(c);
    await platform.module.close();
    expect(await platform.readResults(id)).toEqual(results);
    // Whoever cannot be shown any more keeps the place without a name.
    const names = [null, platform.nicknameOf(players[1] ?? ""), null];
    expect((await platform.readPlaces(id))?.map(([name]) => name)).toEqual(names);
    await expect(
      platform.database
        .updateTable("platform.tournament_result")
        .set({ score: 1 })
        .where("tournament_id", "=", id)
        .execute(),
    ).rejects.toThrow("refuses to update recorded rows");
    expect(await platform.cancelTournament(id)).toEqual({
      status: "refused",
      code: "tournament_is_over",
    });
  });
});

// [test:tournaments/fr-015-interrupted#1]
it("The platform stops between the first and the second prize", async () => {
  const { id, players } = await playToEnd([900, 800, 700]);
  const { wallet } = platform.tournamentOptions;
  let posted = 0;
  const failures: string[] = [];
  const broken = createTournaments({
    ...platform.tournamentOptions,
    reportError: (_error, tournamentId) => void failures.push(tournamentId),
    wallet: {
      ...wallet,
      post: async (tx, entry) => {
        posted += 1;
        if (posted === 2) throw new Error("The platform stops");
        return wallet.post(tx, entry);
      },
    },
  });
  const before = await Promise.all(players.map(beadsOf));
  await broken.close();
  expect(posted).toBe(2);
  expect(failures).toEqual([id]);
  expect(await platform.readResults(id)).toEqual([]);
  expect(await platform.readPayouts(id)).toEqual([]);
  expect(await platform.readReports(id)).toEqual([]);
  expect(await platform.readPool(id)).toBe(300);
  expect(await stateOf(id)).toBe("closing");

  await platform.module.close();
  const after = await Promise.all(players.map(beadsOf));
  expect(after.map((beads, index) => beads - (before[index] ?? 0))).toEqual([150, 90, 60]);
  expect(await platform.readPool(id)).toBe(0);
});

// [test:tournaments/fr-016#1]
it("Two ranked participants when the closing is complete", async () => {
  // The third one paid and never played.
  const { id, players, c } = await playToEnd([900, 800], 3);
  const before = await Promise.all(players.map(beadsOf));
  await platform.module.close();
  expect(await platform.readPage(id, players[0])).toMatchObject({
    state: "cancelled",
    cancelReason: "too_few_participants",
    poolBeads: 0,
    prizes: null,
    standings: null,
    mine: { returned: true, place: null, prizeBeads: null, score: 900, attempts: 1 },
  });
  expect(await Promise.all(players.map(beadsOf))).toEqual(before.map((beads) => beads + 100));
  expect(await platform.readPayouts(id)).toEqual(
    players.toSorted().map((accountId) => ({ kind: "tournament_refund", accountId, amount: 100 })),
  );
  expect(await platform.readPool(id)).toBe(0);
  await platform.module.close();
  expect(await beadsOf(c)).toBe(1000);
});

// [test:tournaments/fr-016-block#1]
it("One of three ranked participants is blocked at the finalization", async () => {
  const { id, players, a } = await playToEnd([900, 800, 700]);
  const before = await Promise.all(players.map(beadsOf));
  await platform.block(a);
  await platform.module.close();
  expect(await platform.readPage(id)).toMatchObject({ cancelReason: "too_few_participants" });
  // The entry also returns to the one who is blocked.
  expect(await Promise.all(players.map(beadsOf))).toEqual(before.map((beads) => beads + 100));
});

// [test:tournaments/fr-018#1]
it("A tournament that ends at 00:00 on the first of a month is finalized", async () => {
  const endsAt = "2027-06-01T00:00:00.000Z";
  platform.clock.moveTo(new Date("2027-05-31T20:00:00.000Z"));
  const id = await platform.open({ endsAt });
  const [a = "", b = "", c = "", idle = ""] = await platform.createEntrants(id, 4);
  await platform.play(a, id, 900);
  await platform.play(b, id, 800);
  await platform.play(c, id, 700);
  // The finalization runs late, and the report still belongs to May.
  platform.clock.moveTo(new Date("2027-06-01T09:30:00.000Z"));
  await platform.module.close();
  const [report, ...more] = await platform.readReports(id);
  expect(more).toEqual([]);
  expect(report).toMatchObject({
    occurredAt: new Date("2027-05-31T23:59:59.999Z"),
    accountId: null,
    payload: {
      tournamentId: id,
      name: { en: "Winter Weekend" },
      games: [METEOR, MEMORY],
      endedAt: endsAt,
      participants: 3,
      ranked: [
        { accountId: a, place: 1, score: 900 },
        { accountId: b, place: 2, score: 800 },
        { accountId: c, place: 3, score: 700 },
      ],
    },
  });
  const paid = report?.payload.entries.map(({ accountId, amount }) => [accountId, amount]);
  expect(paid).toEqual([a, b, c, idle].toSorted().map((player) => [player, 100]));

  const cancelled = await platform.open();
  await platform.createEntrants(cancelled, 1);
  await platform.moveToEnd(cancelled);
  await platform.module.close();
  expect(await stateOf(cancelled)).toBe("cancelled");
  expect(await platform.readReports(cancelled)).toEqual([]);
});

// The rules of Meteor Rush for its performance. Memory Grid uses its points.
const meteor = (points: number) => Math.floor((points * 1000) / 2400);

// [test:tournaments/sc-001#1]
it("The example of the economy is played and finalized", async () => {
  const id = await platform.open();
  const [a = "", b = "", c = "", d = ""] = await platform.createEntrants(id, 4);
  const played = [
    [a, METEOR, 10, meteor(1200)],
    [a, MEMORY, 100, 520],
    [b, METEOR, 20, meteor(1800)],
    [b, MEMORY, 10, 300],
    [c, METEOR, 10, meteor(600)],
    [c, METEOR, 10, meteor(700)],
    [c, MEMORY, 50, 610],
    [d, METEOR, 100, meteor(2400)],
  ] as const;
  for (const [player, gameId, stake, performance] of played) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
    await platform.play(player, id, performance, { gameId, stake });
  }
  await platform.moveToEnd(id);
  await platform.module.close();
  expect(await platform.readResults(id)).toEqual([
    { accountId: c, place: 1, score: 1151, attempts: 3, prize: 200 },
    { accountId: b, place: 2, score: 1050, attempts: 2, prize: 120 },
    { accountId: a, place: 3, score: 1020, attempts: 2, prize: 80 },
    { accountId: d, place: 4, score: 1000, attempts: 1, prize: 0 },
  ]);
  const payouts = (await platform.readPayouts(id)).map(({ accountId, amount }) => [
    accountId,
    amount,
  ]);
  expect(payouts).toEqual([
    [c, 200],
    [b, 120],
    [a, 80],
  ]);
  expect(await platform.enter(d, id, { key: randomUUID() })).toMatchObject({ status: 200 });
});

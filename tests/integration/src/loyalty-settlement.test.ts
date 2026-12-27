import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { readCode } from "./identity/start-identity.ts";
import { startLoyalty, type TestLoyalty } from "./loyalty-fixture.ts";
import { describeEntry } from "./wallet/fixture.ts";

let platform: TestLoyalty;
beforeAll(async () => {
  platform = await startLoyalty();
});
afterAll(() => platform[Symbol.asyncDispose]());
beforeEach(() => platform.startAt("2027-01-15T12:00:00.000Z"));

/** A player whose level in January gives a multiplier in February, which is the running season. */
async function createReturning(level: number): Promise<string> {
  const player = await platform.createPlayer();
  await platform.moveTo("2027-02-10T12:00:00.000Z");
  await platform.run((tx) => platform.finalizeIn(tx, "2027-01", [{ accountId: player, level }]));
  return player;
}

// [test:loyalty/fr-002#1]
describe("A settlement", () => {
  it("grants stitches for the spend and the active day together with the payout", async () => {
    const player = await createReturning(11);
    await platform.giveBooster(player);
    const { id, server } = await platform.begin(player, { stake: 50 });
    await server.askForOffer(1);
    await platform.buyContinue(player, id, 1);
    expect(await platform.readGrants(player)).toEqual([]);
    const resultId = randomUUID();
    await server.result({ continuesApplied: 1 }, resultId);

    const { state, effects } = await platform.readSession(player, id);
    expect(state).toBe("settled");
    expect(effects?.loyalty).toEqual({ stitches: 123, activeDayStitches: 55, provisional: false });
    expect((await platform.balances(player)).stitches).toBe(178);

    // The result arrives again.
    expect((await server.result({ continuesApplied: 1 }, resultId)).status).toBe(200);
    expect((await platform.balances(player)).stitches).toBe(178);
  });

  // [test:loyalty/fr-002-failure#1]
  it("leaves neither stitches nor a result behind if a later part fails", async () => {
    const player = await platform.createPlayer();
    const { id, server } = await platform.begin(player);
    const resultId = randomUUID();
    platform.failAt("progression");
    const failed = await server.result({}, resultId);
    expect([failed.status, readCode(failed)]).toEqual([503, "unavailable"]);
    expect(await platform.balances(player)).toEqual({ beads: 950, stitches: 0 });
    expect(await platform.readGrants(player)).toEqual([]);
    expect(await platform.readPostings(player)).toEqual([]);
    expect((await platform.readSession(player, id)).state).toBe("active");

    platform.failAt();
    await server.result({}, resultId);
    expect((await platform.balances(player)).stitches).toBe(100);
    expect(await platform.readGrants(player)).toHaveLength(2);
  });

  it("counts the spend in full, whatever the result and a block of the account", async () => {
    const player = await platform.createPlayer();
    const { server } = await platform.begin(player, { stake: 20 });
    await platform.block(player);
    await server.result({ performance: 0, score: 0 });
    expect(await platform.readPostings(player)).toEqual([
      ["loyalty_session", 20],
      ["loyalty_activity", 50],
    ]);
  });
});

// [test:loyalty/fr-003#1]
it("grants nothing for a refund, a demo and the entry of a cancelled tournament", async () => {
  const player = await platform.createPlayer();
  const { id, server } = await platform.begin(player);
  await server.failure();
  expect((await platform.readSession(player, id)).state).toBe("refunded");
  // The result comes too late.
  expect((await server.result()).status).toBe(409);

  // A demo has no session, so nobody can report a result for it.
  const demo = platform.createServer(randomUUID());
  expect((await demo.result()).status).toBe(404);

  const tournamentId = randomUUID();
  await platform.post(describeEntry(player, tournamentId, 100));
  await platform.post({
    key: `tournament:${tournamentId}:refund`,
    kind: "tournament_refund",
    reference: { type: "tournament", id: tournamentId },
    postings: [
      { side: "escrow", tournamentId, currency: "beads", amount: -100 },
      { side: "player", accountId: player, currency: "beads", amount: 100 },
    ],
  });
  // Only what is reported as finalized can lead to a grant.
  expect(platform.loyalty.consumers.flatMap(({ events }) => events)).toEqual([
    "tournament.finalized",
    "season.finalized",
  ]);
  expect(await platform.balances(player)).toEqual({ beads: 1000, stitches: 0 });
  expect(await platform.readGrants(player)).toEqual([]);
  expect(await platform.readOverview(player)).toMatchObject({ activeDay: { granted: false } });
});

// [test:loyalty/fr-003-continue#1]
it("grants nothing for a continue that was returned", async () => {
  const player = await platform.createPlayer();
  const { id, server } = await platform.begin(player, { stake: 50 });
  await server.askForOffer(1);
  await platform.buyContinue(player, id, 1);
  await server.result({ continuesApplied: 0 });
  expect(await platform.readGrants(player)).toMatchObject([
    { cause: "session", base: 50, amount: 50 },
    { cause: "active_day" },
  ]);
});

// [test:loyalty/fr-004#1]
it("takes season, multiplier and day from the charge if the month ends before the settlement", async () => {
  const player = await platform.createPlayer();
  await platform.moveTo("2027-02-01T00:00:00.000Z");
  await platform.run((tx) =>
    platform.finalizeIn(tx, "2027-01", [{ accountId: player, level: 31 }]),
  );
  await platform.moveTo("2027-02-28T23:59:59.000Z");
  const { server } = await platform.begin(player);
  await platform.moveTo("2027-03-01T00:10:00.000Z");
  await server.result();
  const rows = await platform.selectGrants(player).execute();
  const ofFebruary = { season_id: "2027-02", multiplier: 1300, provisional: false };
  expect(rows).toMatchObject([
    { ...ofFebruary, cause: "session", amount: 65 },
    { ...ofFebruary, cause: "active_day", cause_id: "2027-02-28", amount: 65 },
  ]);
  // The new day is still open, and its season has another multiplier.
  expect(await platform.readOverview(player)).toMatchObject({
    multiplier: { seasonId: "2027-03", permille: 1000, final: false },
    activeDay: { day: "2027-03-01", granted: false },
  });
  const next = await platform.begin(player);
  await next.server.result();
  expect((await platform.selectGrants(player).execute()).slice(2)).toMatchObject([
    { season_id: "2027-03", multiplier: 1000, provisional: true },
    { season_id: "2027-03", cause: "active_day", cause_id: "2027-03-01", provisional: true },
  ]);
});

// [test:loyalty/fr-004-end#1]
it("counts a booster until the last millisecond before its end, at the charge", async () => {
  const [inTime, late] = [await platform.createPlayer(), await platform.createPlayer()];
  await platform.giveBooster(inTime);
  await platform.giveBooster(late);
  const end = platform.clock().getTime() + 24 * 3_600_000;
  platform.clock.moveTo(new Date(end - 1));
  const first = await platform.begin(inTime);
  platform.clock.moveTo(new Date(end));
  const second = await platform.begin(late);
  // Both are settled after the end.
  platform.clock.moveBy(20_000);
  await first.server.result();
  await second.server.result();
  expect((await platform.readGrants(inTime))[0]).toMatchObject({ booster: 1500, amount: 75 });
  expect((await platform.readGrants(late))[0]).toMatchObject({ booster: 1000, amount: 50 });
});

it("does not count a booster that starts between the charge and the settlement", async () => {
  const player = await platform.createPlayer();
  const { server } = await platform.begin(player);
  platform.clock.moveBy(1);
  await platform.giveBooster(player);
  await server.result();
  expect((await platform.readGrants(player))[0]).toMatchObject({ booster: 1000, amount: 50 });
});

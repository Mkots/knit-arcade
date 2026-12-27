import { createLoyalty } from "@knit-arcade/api/loyalty";
import type { Transaction } from "@knit-arcade/database";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { startLoyalty, type TestLoyalty } from "./loyalty-fixture.ts";

let platform: TestLoyalty;
beforeAll(async () => {
  platform = await startLoyalty();
});
afterAll(() => platform[Symbol.asyncDispose]());
beforeEach(async () => {
  await platform.loyalty.stop();
  await platform.startAt("2027-01-15T12:00:00.000Z");
});

/** Players who played in January and come back in the first minutes of February, while January is not finalized. */
async function createReturning(count = 1): Promise<string[]> {
  const players: string[] = [];
  for (let index = 0; index < count; index += 1) players.push(await platform.createPlayer());
  await platform.moveTo("2027-02-01T00:03:00.000Z");
  return players;
}

const finalize = async (levels: Readonly<Record<string, number>>): Promise<void> => {
  const results = Object.entries(levels).map(([accountId, level]) => ({ accountId, level }));
  await platform.run((tx) => platform.finalizeIn(tx, "2027-01", results));
  platform.outbox.wake();
};

const readRun = () =>
  platform.database
    .selectFrom("platform.loyalty_correction_run")
    .select(["season_id as seasonId", "completed_at as completedAt"])
    .executeTakeFirst();

const untilCompleted = () =>
  expect.poll(async () => (await readRun())?.completedAt).toBeInstanceOf(Date);

// [test:loyalty/fr-008#1]
it("pays a grant at the start of a season at once, and marks it as provisional", async () => {
  const [player = ""] = await createReturning();
  await platform.giveBooster(player);
  const { id, server } = await platform.begin(player, { stake: 50 });
  await server.askForOffer(1);
  await platform.buyContinue(player, id, 1);
  await server.result({ continuesApplied: 1 });
  expect((await platform.balances(player)).stitches).toBe(112 + 50);
  expect((await platform.readSession(player, id)).effects?.loyalty).toEqual({
    stitches: 112,
    activeDayStitches: 50,
    provisional: true,
  });
  const unknown = { multiplier: 1000, provisional: true, correction: null };
  expect(await platform.readGrants(player)).toEqual([
    { cause: "session", base: 75, booster: 1500, amount: 112, ...unknown },
    { cause: "active_day", base: 50, booster: 1000, amount: 50, ...unknown },
  ]);
  expect(await platform.readOverview(player)).toMatchObject({
    multiplier: { seasonId: "2027-02", permille: 1000, final: false, basedOn: null },
  });
});

describe("After the finalization", () => {
  // [test:loyalty/fr-009#1]
  it("each provisional grant gets its difference once, and is final", async () => {
    const [player = "", newcomer = ""] = await createReturning(2);
    await platform.giveBooster(player);
    await platform.settle(player, { spend: 75 });
    await platform.settle(newcomer, { spend: 75 });
    platform.loyalty.start();
    await finalize({ [player]: 11 });
    await untilCompleted();
    const corrected = [
      ["loyalty_session", 112],
      ["loyalty_activity", 50],
      ["loyalty_season_topup", 11],
      ["loyalty_season_topup", 5],
    ];
    expect(await platform.readPostings(player)).toEqual(corrected);
    expect(await platform.readGrants(player)).toMatchObject([
      { amount: 112, multiplier: 1000, provisional: false, correction: 11 },
      { amount: 50, multiplier: 1000, provisional: false, correction: 5 },
    ]);
    expect((await platform.readList(player)).grants).toMatchObject([
      { cause: "active_day", correction: { multiplier: 1100, amount: 5 } },
      { cause: "session", correction: { multiplier: 1100, amount: 11 } },
    ]);

    // The finalization is announced again, and the process starts again.
    await platform.run((tx) =>
      platform.outbox.publish(tx, {
        name: "season.finalized",
        version: 1,
        occurredAt: platform.clock(),
        accountId: null,
        payload: {
          seasonId: "2027-01",
          nextSeasonId: "2027-02",
          finalizedAt: platform.clock().toISOString(),
          participants: 1,
        },
      }),
    );
    platform.outbox.wake();
    await platform.loyalty.stop();
    platform.loyalty.start();
    await platform.loyalty.stop();
    expect(await platform.readPostings(player)).toEqual(corrected);
    expect(await readRun()).toMatchObject({ seasonId: "2027-02" });

    // From now on, the final multiplier counts at once.
    platform.clock.moveBy(1000);
    expect(await platform.settle(player, { spend: 100 })).toMatchObject({
      stitches: 165,
      provisional: false,
    });
  });

  // [test:loyalty/fr-009-zero#1]
  it("a multiplier of 1000 makes the grant final without an entry in the ledger", async () => {
    const [player = ""] = await createReturning();
    await platform.settle(player, { spend: 75 });
    const before = await platform.readLedger(player);
    platform.loyalty.start();
    await finalize({ [player]: 1 });
    await untilCompleted();
    expect(await platform.readGrants(player)).toMatchObject([
      { provisional: false, correction: 0 },
      { provisional: false, correction: 0 },
    ]);
    expect(await platform.readLedger(player)).toEqual(before);
  });

  // [test:loyalty/fr-009-interrupted#1]
  it("a correction that stopped after the first of three players goes on with the others", async () => {
    const players = await createReturning(3);
    for (const player of players) await platform.settle(player, { spend: 100 });
    await finalize(Object.fromEntries(players.map((player) => [player, 11])));
    await expect.poll(readRun).toBeDefined();

    const { loyaltyOptions: options } = platform;
    const stopped = Promise.withResolvers<void>();
    const interrupted = createLoyalty({
      ...options,
      post: (tx: Transaction, entry) => {
        stopped.resolve(interrupted.stop());
        return options.post(tx, entry);
      },
    });
    interrupted.start();
    await stopped.promise;
    const readCorrected = async () => {
      const grants = await Promise.all(players.map((player) => platform.readGrants(player)));
      return grants.map((each) => each.filter(({ provisional }) => !provisional).length);
    };
    expect(await readCorrected()).toEqual([2, 0, 0]);
    expect((await readRun())?.completedAt).toBeNull();

    platform.loyalty.start();
    await untilCompleted();
    expect(await readCorrected()).toEqual([2, 2, 2]);
    for (const player of players) {
      expect((await platform.balances(player)).stitches).toBe(165);
      expect(await platform.readPostings(player)).toHaveLength(4);
    }
  });

  it("an account that cannot be corrected keeps nobody else waiting, and is reported once", async () => {
    const [broken = "", player = ""] = (await createReturning(2)).toSorted();
    await platform.settle(broken, { spend: 100 });
    await platform.settle(player, { spend: 100 });
    await finalize({ [broken]: 11, [player]: 11 });
    await expect.poll(readRun).toBeDefined();
    await platform.moveTo("2027-02-01T00:08:00.001Z");
    const { loyaltyOptions: options } = platform;
    const failing = createLoyalty({
      ...options,
      post: (tx, entry) =>
        entry.postings.some((each) => each.side === "player" && each.accountId === broken)
          ? Promise.reject(new Error("The wallet is broken"))
          : options.post(tx, entry),
    });
    const before = platform.reports.length;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      failing.start();
      await expect
        .poll(async () => (await platform.readGrants(player)).map(({ correction }) => correction))
        .toEqual([10, 5]);
      await expect.poll(() => platform.reports.length).toBe(before + 1);
      await failing.stop();
    }
    expect((await readRun())?.completedAt).toBeNull();
    platform.loyalty.start();
    await untilCompleted();
    expect((await platform.balances(broken)).stitches).toBe(165);
  });
});

// [test:loyalty/fr-009-race#1]
describe("A session that is settled at the moment of the finalization", () => {
  it("holds the finalization back, and is corrected afterwards", async () => {
    const [player = ""] = await createReturning();
    await platform.giveBooster(player);
    platform.loyalty.start();
    let finalizing: Promise<void> | undefined;
    const { settlementParticipant } = platform.loyalty;
    await platform.run(async (tx) => {
      await platform.accounts.lockAccount(tx, player);
      await platform.wallet.lockWallets(tx, [player]);
      const answer = await settlementParticipant.settle(tx, describeSettled(player));
      expect(answer).toMatchObject({ stitches: 112, provisional: true });
      finalizing = finalize({ [player]: 11 });
      await platform.untilWaiting(1);
    }, platform.connect());
    await finalizing;
    await untilCompleted();
    expect((await platform.readGrants(player))[0]).toMatchObject({ amount: 112, correction: 11 });
    expect((await platform.balances(player)).stitches).toBe(123 + 55);
  });

  it("waits for a finalization that came first, and is final from the start", async () => {
    const [player = ""] = await createReturning();
    await platform.giveBooster(player);
    platform.loyalty.start();
    let settling: Promise<unknown> | undefined;
    await platform.run(async (tx) => {
      await platform.finalizeIn(tx, "2027-01", [{ accountId: player, level: 11 }]);
      settling = platform.settle(player, { spend: 75 });
      await platform.untilWaiting(1);
    }, platform.connect());
    expect(await settling).toEqual({ stitches: 123, activeDayStitches: 55, provisional: false });
    platform.outbox.wake();
    await untilCompleted();
    expect((await platform.balances(player)).stitches).toBe(123 + 55);
  });
});

const describeSettled = (accountId: string) => ({
  gameSessionId: crypto.randomUUID(),
  accountId,
  gameId: "meteor-rush",
  definitionVersion: 1,
  tournamentId: null,
  chargedAt: platform.clock(),
  settledAt: platform.clock(),
  stake: 50 as const,
  continuesApplied: 1,
  spend: 75,
  outcome: "defeated" as const,
  score: 1,
  performance: 1,
  payout: 0,
  durationMs: 1000,
});

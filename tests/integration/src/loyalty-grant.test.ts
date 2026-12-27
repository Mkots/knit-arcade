import { randomUUIDv7 } from "node:crypto";

import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

import { startLoyalty, type TestLoyalty } from "./loyalty-fixture.ts";

let platform: TestLoyalty;
beforeAll(async () => {
  platform = await startLoyalty();
});
afterAll(() => platform[Symbol.asyncDispose]());
beforeEach(() => platform.startAt("2027-01-15T12:00:00.000Z"));

// [test:loyalty/fr-007#1]
it("grants each cause once, also for 20 calls at the same time, and returns the first grants", async () => {
  const player = await platform.createPlayer();
  const cause = { spend: 75, gameSessionId: randomUUIDv7() };
  const pool = platform.connect();
  const answers = await Promise.all(
    Array.from({ length: 20 }, () => platform.settle(player, cause, pool)),
  );
  const first = { stitches: 75, activeDayStitches: 50, provisional: false };
  expect(answers).toEqual(answers.map(() => first));
  expect(await platform.settle(player, cause)).toEqual(first);
  expect(await platform.readPostings(player)).toEqual([
    ["loyalty_session", 75],
    ["loyalty_activity", 50],
  ]);
  expect((await platform.balances(player)).stitches).toBe(125);
  expect(await platform.readGrants(player)).toHaveLength(2);
});

it("returns a provisional grant as it was paid, also after its correction", async () => {
  const player = await platform.createPlayer();
  await platform.moveTo("2027-02-01T00:05:00.000Z");
  const cause = { spend: 100, gameSessionId: randomUUIDv7() };
  const first = await platform.settle(player, cause);
  expect(first).toEqual({ stitches: 100, activeDayStitches: 50, provisional: true });
  platform.loyalty.start();
  await platform.run((tx) =>
    platform.finalizeIn(tx, "2027-01", [{ accountId: player, level: 21 }]),
  );
  platform.outbox.wake();
  await expect
    .poll(async () => (await platform.readGrants(player)).map(({ correction }) => correction))
    .toEqual([20, 10]);
  await platform.loyalty.stop();
  expect(await platform.settle(player, cause)).toEqual(first);
  expect((await platform.balances(player)).stitches).toBe(180);
});

// [test:loyalty/fr-011#1]
it("records what is needed to calculate each amount again", async () => {
  const player = await platform.createPlayer();
  await platform.moveTo("2027-02-10T09:00:00.000Z");
  await platform.run((tx) =>
    platform.finalizeIn(tx, "2027-01", [{ accountId: player, level: 11 }]),
  );
  await platform.giveBooster(player);
  const chargedAt = platform.clock();
  const gameSessionId = randomUUIDv7();
  platform.clock.moveBy(60_000);
  await platform.settle(player, { spend: 75, chargedAt, gameSessionId });
  const { tournamentId } = await platform.finalizeTournament({ [player]: 100 });
  await expect.poll(() => platform.readGrants(player)).toHaveLength(3);

  const rows = await platform.selectGrants(player).execute();
  const common = {
    account_id: player,
    season_id: "2027-02",
    multiplier: 1100,
    provisional: false,
    final_multiplier: null,
    correction: null,
  };
  expect(rows).toMatchObject([
    {
      ...common,
      cause: "session",
      cause_id: gameSessionId,
      reference_id: gameSessionId,
      decided_at: chargedAt,
      base: 75,
      booster: 1500,
      amount: 123,
      created_at: platform.clock(),
    },
    {
      ...common,
      cause: "active_day",
      cause_id: "2027-02-10",
      reference_id: gameSessionId,
      decided_at: chargedAt,
      base: 50,
      booster: 1000,
      amount: 55,
    },
    {
      ...common,
      cause: "tournament_entry",
      reference_id: tournamentId,
      decided_at: new Date(platform.clock().getTime() - 1),
      base: 100,
      booster: 1000,
      amount: 110,
    },
  ]);
  for (const { base, multiplier, booster, amount } of rows) {
    const exact = BigInt(base) * BigInt(multiplier) * BigInt(booster);
    expect(BigInt(amount)).toBe(exact / 1_000_000n);
  }
});

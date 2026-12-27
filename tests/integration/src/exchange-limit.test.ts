import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

import { startExchange, type TestExchange } from "./exchange-support.ts";

const NOW = new Date("2027-01-04T18:00:00.000Z");
const LAST_INSTANT = new Date("2027-01-04T23:59:59.999Z");
const MIDNIGHT = new Date("2027-01-05T00:00:00.000Z");

let platform: TestExchange;
beforeAll(async () => {
  platform = await startExchange();
});
beforeEach(() => platform.clock.moveTo(NOW));
afterAll(() => platform[Symbol.asyncDispose]());

const refusedWith = (remaining: number) => ({
  status: 409,
  isRepetition: false,
  code: "exchange_limit_reached",
  details: { remaining, resetsAt: MIDNIGHT.toISOString() },
});

// [test:currency-exchange/fr-004#2]
it("exchanges 5000 stitches on one day and not one step more", async () => {
  const player = await platform.createPlayerWithStitches(50_000);
  expect(await platform.exchange(player, 5100)).toEqual(refusedWith(5000));
  expect(await platform.exchange(player, 4900)).toMatchObject({ status: 200 });
  expect(await platform.exchange(player, 200)).toEqual(refusedWith(100));
  expect(await platform.quote(player, 200)).toMatchObject({ code: "exchange_limit_reached" });
  expect(await platform.readState(player)).toMatchObject({ limit: { remaining: 100 } });
  expect(await platform.exchange(player, 100)).toMatchObject({ status: 200 });
  expect(await platform.exchange(player, 100)).toEqual(refusedWith(0));
  expect(await platform.readState(player)).toMatchObject({
    state: "limit_reached",
    largestAmount: 0,
    limit: { remaining: 0, resetsAt: MIDNIGHT.toISOString() },
  });
  expect(await platform.balances(player)).toEqual({ stitches: 45_000, beads: 1250 });
});

it("does not give anything of the day back when an administrator removes the beads", async () => {
  const player = await platform.createPlayerWithStitches(20_000);
  await platform.exchange(player, 5000);
  await platform.run((tx) =>
    platform.wallet.adjustBalance(tx, {
      accountId: player,
      currency: "beads",
      amount: -250,
      reason: "Undone by hand",
      key: `admin:${player}`,
      actor: { administratorId: player },
    }),
  );
  expect(await platform.exchange(player, 100)).toEqual(refusedWith(0));
});

// [test:currency-exchange/fr-004-concurrent#2]
it("carries out one of two exchanges of 3000 stitches at the same time", async () => {
  const player = await platform.createPlayerWithStitches(20_000);
  const letGo = await platform.holdWallet(player);
  const exchanging = [platform.exchange(player, 3000), platform.exchange(player, 3000)];
  await platform.untilWaiting(2);
  await letGo();
  const answers = await Promise.all(exchanging);
  expect(answers.filter(({ status }) => status === 200)).toHaveLength(1);
  expect(answers.find(({ status }) => status !== 200)).toEqual(refusedWith(2000));
  expect(await platform.balances(player)).toEqual({ stitches: 17_000, beads: 1150 });
});

// [test:currency-exchange/fr-004-midnight#2]
it("counts the last millisecond and the first one for two days", async () => {
  const player = await platform.createPlayerWithStitches(30_000);
  platform.clock.moveTo(LAST_INSTANT);
  expect(await platform.exchange(player, 5000)).toMatchObject({ status: 200 });
  expect(await platform.exchange(player, 100)).toEqual(refusedWith(0));
  platform.clock.moveTo(MIDNIGHT);
  expect(await platform.readState(player)).toMatchObject({ limit: { remaining: 5000 } });
  expect(await platform.exchange(player, 5000)).toMatchObject({ status: 200 });
  expect(await platform.balances(player)).toEqual({ stitches: 20_000, beads: 1500 });
});

// Waiting for a lock takes time, in which a day can end.
it("counts an exchange for the day at which it got the wallet", async () => {
  const player = await platform.createPlayerWithStitches(20_000);
  platform.clock.moveTo(LAST_INSTANT);
  const letGo = await platform.holdWallet(player);
  const exchanging = platform.exchange(player, 5000);
  await platform.untilWaiting(1);
  platform.clock.moveTo(MIDNIGHT);
  await letGo();
  expect((await exchanging).status).toBe(200);
  expect(await platform.readState(player)).toMatchObject({ limit: { remaining: 0 } });
});

// [test:currency-exchange/sc-001#2]
it("lets 5 of 50 simultaneous exchanges of 1000 stitches through", async () => {
  const player = await platform.createPlayerWithStitches(50_000);
  const letGo = await platform.holdWallet(player);
  const exchanging = Array.from({ length: 50 }, () => platform.exchange(player, 1000));
  // Those who have a connection wait for each other now.
  await platform.untilWaiting(2);
  await letGo();
  const answers = await Promise.all(exchanging);
  expect(answers.filter(({ status }) => status === 200)).toHaveLength(5);
  expect(answers.filter(({ code }) => code === "exchange_limit_reached")).toHaveLength(45);
  expect(await platform.balances(player)).toEqual({ stitches: 45_000, beads: 1250 });
  expect(await platform.readExchanges(player)).toHaveLength(5);
});

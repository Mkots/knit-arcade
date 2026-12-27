import { randomUUIDv7 } from "node:crypto";

import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  describeEntry,
  describePrize,
  describeStake,
  startWallet,
  type TestWallet,
} from "./fixture.ts";

let platform: TestWallet;
beforeAll(async () => {
  platform = await startWallet();
});
afterAll(() => platform[Symbol.asyncDispose]());

const readCodes = (results: readonly PromiseSettledResult<unknown>[]) =>
  results.flatMap((result) => (result.status === "rejected" ? [Object(result.reason).code] : []));

// [test:wallet/fr-004-concurrent#1]
it("lets one of two debits of 50 beads through if the balance is 50", async () => {
  const player = await platform.createPlayerWith(50);
  const release = await platform.holdWallet(player);
  const debits = Promise.allSettled([
    platform.post(describeStake(player, 50)),
    platform.post(describeStake(player, 50)),
  ]);
  await platform.untilWaiting(2);
  await release();
  const results = await debits;
  expect(readCodes(results)).toEqual(["insufficient_balance"]);
  expect(await platform.balances(player)).toMatchObject({ beads: 0 });
  // The starting balance, the way to 50 beads, and one debit.
  expect(await platform.readLedger(player)).toHaveLength(3);
});

describe("An escrow at the same time", () => {
  it("never pays more than it holds, although no wallet connects the payments", async () => {
    const tournament = randomUUIDv7();
    const donor = await platform.createPlayer();
    await platform.post(describeEntry(donor, tournament, 100));
    const winners = await Promise.all([platform.createPlayer(), platform.createPlayer()]);
    const results = await Promise.allSettled(
      winners.map((winner, index) =>
        platform.post(describePrize(winner, tournament, 60, index + 1)),
      ),
    );
    expect(readCodes(results)).toEqual(["insufficient_balance"]);
    const beads = await Promise.all(winners.map((winner) => platform.balances(winner)));
    expect(new Set(beads.map((balance) => balance.beads))).toEqual(new Set([1000, 1060]));
  });
});

// [test:wallet/fr-007-concurrent#1]
describe("The key of a stake that arrives twice at the same time", () => {
  it("has one transaction, and both calls return it", async () => {
    const player = await platform.createPlayer();
    const entry = describeStake(player, 50);
    const release = await platform.holdWallet(player);
    const stakes = [platform.post(entry), platform.post(entry)];
    await platform.untilWaiting(2);
    await release();
    const results = await Promise.all(stakes);
    expect(new Set(results.map(({ transactionId }) => transactionId)).size).toBe(1);
    expect(results.filter(({ replayed }) => replayed)).toHaveLength(1);
    expect(results.map(({ balancesAfter }) => balancesAfter)).toEqual([
      { beads: 950 },
      { beads: 950 },
    ]);
    expect(await platform.readLedger(player)).toHaveLength(2);
  });

  it("belongs to the first of two players whose wallets do not wait for each other", async () => {
    const [first, second] = [await platform.createPlayer(), await platform.createPlayer()];
    const entry = describeStake(first, 50);
    const isPosted = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const winning = platform.run(async (tx) => {
      const posted = await platform.wallet.post(tx, entry);
      isPosted.resolve();
      await release.promise;
      return posted;
    });
    await isPosted.promise;
    const losing = Promise.allSettled([
      platform.post({ ...describeStake(second, 50, entry.key), reference: entry.reference }),
    ]);
    // It waits for the key itself, which is not committed yet.
    await platform.untilWaiting(1);
    release.resolve();
    expect(await winning).toMatchObject({ replayed: false });
    expect(readCodes(await losing)).toEqual(["idempotency_conflict"]);
    expect(await platform.balances(second)).toMatchObject({ beads: 1000 });
  });
});

// [test:wallet/sc-002#1]
it("spends 100 beads once with 100 debits of 10 beads at the same time", async () => {
  const player = await platform.createPlayerWith(100);
  // More connections than one process has, so that many debits really wait at the lock. All of them are open before the lock is
  // held, because a pool does not wait long for a new one.
  const pools = Array.from({ length: 5 }, () => platform.connect());
  await Promise.all(
    pools.flatMap((pool) =>
      Array.from({ length: 10 }, () => sql`select pg_sleep(0.2)`.execute(pool)),
    ),
  );
  const release = await platform.holdWallet(player);
  const debits = Promise.allSettled(
    Array.from({ length: 100 }, (_, index) =>
      platform.post(describeStake(player, 10), pools[index % pools.length]),
    ),
  );
  await platform.untilWaiting(50);
  await release();
  const results = await debits;
  expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(10);
  expect(new Set(readCodes(results))).toEqual(new Set(["insufficient_balance"]));
  expect(await platform.balances(player)).toMatchObject({ beads: 0 });
  const ledger = await platform.readLedger(player);
  expect(ledger.slice(-10).map(({ balance }) => balance)).toEqual([
    90, 80, 70, 60, 50, 40, 30, 20, 10, 0,
  ]);
});

describe("Operations about several wallets", () => {
  it("do not wait for each other for good if they lock them together", async () => {
    const [one, two] = [await platform.createPlayer(), await platform.createPlayer()];
    const pay = (order: readonly string[]) =>
      platform.run(async (tx) => {
        await platform.wallet.lockWallets(tx, order);
        for (const player of order) await platform.wallet.post(tx, describeStake(player, 1));
      });
    await Promise.all(
      Array.from({ length: 20 }, (_, index) => pay(index % 2 === 0 ? [one, two] : [two, one])),
    );
    expect(await platform.balances(one)).toMatchObject({ beads: 980 });
    expect(await platform.balances(two)).toMatchObject({ beads: 980 });
  });
});

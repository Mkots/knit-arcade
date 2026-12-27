import { randomUUID, randomUUIDv7 } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  describeExchange,
  describePayout,
  describeStake,
  describeStitches,
  startWallet,
  type TestWallet,
} from "./fixture.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const REASON = "Payout was lost in the incident of 4 January";
const MARA = { administratorId: randomUUIDv7() };

let platform: TestWallet;
beforeAll(async () => {
  platform = await startWallet();
});
afterAll(() => platform[Symbol.asyncDispose]());

type Adjustment = Parameters<TestWallet["wallet"]["adjustBalance"]>[1];
type Search = Parameters<TestWallet["wallet"]["transactionsForAdmin"]>[1];

const describeAdjustment = (accountId: string, change: Partial<Adjustment> = {}): Adjustment => ({
  accountId,
  currency: "beads",
  amount: 500,
  reason: REASON,
  key: `admin:${randomUUID()}`,
  actor: MARA,
  ...change,
});
const adjust = (adjustment: Adjustment) =>
  platform.run((tx) => platform.wallet.adjustBalance(tx, adjustment));

async function search(options: Search) {
  const page = await platform.run((tx) => platform.wallet.transactionsForAdmin(tx, options));
  if (page.status !== "found") throw new Error(`The search was refused: ${page.code}`);
  return page;
}

const close = (accountId: string) =>
  platform.run((tx) => platform.wallet.walletParticipant.closeAccount(tx, accountId));

// [test:wallet/fr-015#1]
describe("A correction", () => {
  it("adds and removes beads and stitches, with the administrator and the reason", async () => {
    const player = await platform.createPlayer();
    const added = await adjust(describeAdjustment(player, { reason: `  ${REASON}  ` }));
    expect(added).toEqual({
      status: "done",
      transactionId: expect.any(String),
      currency: "beads",
      balanceAfter: 1500,
    });
    const most = { currency: "stitches", amount: 10_000, reason: "x".repeat(500) } as const;
    expect(await adjust(describeAdjustment(player, most))).toMatchObject({ balanceAfter: 10_000 });
    const all = { ...most, amount: -10_000, reason: "x".repeat(10) };
    expect(await adjust(describeAdjustment(player, all))).toMatchObject({ balanceAfter: 0 });
    expect(await platform.balances(player)).toEqual({ beads: 1500, stitches: 0 });
    const { entries } = await search({ accountId: player });
    expect(entries.map(({ administratorId, reason }) => [administratorId, reason])).toEqual([
      [MARA.administratorId, all.reason],
      [MARA.administratorId, most.reason],
      [MARA.administratorId, REASON],
      [null, null],
    ]);
  });

  it.each([
    ["an amount of 0", { amount: 0 }],
    ["more than 10 000", { amount: 10_001 }],
    ["less than -10 000", { amount: -10_001 }],
    ["half a bead", { amount: 0.5 }],
    ["a reason of 9 characters", { reason: "a mistake" }],
    ["a reason of 9 characters and spaces", { reason: "   a mistake   " }],
    ["a reason of 501 characters", { reason: "x".repeat(501) }],
  ])("is refused with %s", async (_, change) => {
    const player = await platform.createPlayer();
    expect(await adjust(describeAdjustment(player, change))).toEqual({
      status: "refused",
      code: "invalid_request",
    });
    expect(await platform.readLedger(player)).toHaveLength(1);
  });

  it("happens once for each command, and only with the same content", async () => {
    const player = await platform.createPlayer();
    const adjustment = describeAdjustment(player);
    const first = await adjust(adjustment);
    expect(await adjust(adjustment)).toEqual(first);
    for (const change of [
      { amount: 499 },
      { reason: `${REASON} 2027` },
      { actor: { administratorId: randomUUIDv7() } },
    ]) {
      expect(await adjust({ ...adjustment, ...change })).toEqual({
        status: "refused",
        code: "idempotency_conflict",
      });
    }
    expect(await platform.balances(player)).toMatchObject({ beads: 1500 });
  });

  it("reaches a blocked player, but nobody whose account is deleted or never existed", async () => {
    const player = await platform.createPlayer();
    await platform.block(player);
    expect(await adjust(describeAdjustment(player))).toMatchObject({ status: "done" });
    await close(player);
    expect(await adjust(describeAdjustment(player))).toEqual({
      status: "refused",
      code: "wallet_closed",
    });
    expect(await adjust(describeAdjustment(randomUUIDv7()))).toEqual({
      status: "refused",
      code: "not_found",
    });
  });

  // [test:wallet/fr-015-refused#1]
  it("of -301 beads with a balance of 300 is refused as a whole, and lets the caller go on", async () => {
    const player = await platform.createPlayerWith(300);
    const recorded = await platform.run(async (tx) => {
      const adjustment = describeAdjustment(player, { amount: -301 });
      expect(await platform.wallet.adjustBalance(tx, adjustment)).toEqual({
        status: "refused",
        code: "insufficient_balance",
      });
      // The audit of the refusal is written in the same transaction.
      return platform.wallet.balances(tx, player);
    });
    expect(recorded).toMatchObject({ beads: 300 });
    expect(await platform.readLedger(player)).toHaveLength(2);
    expect(await adjust(describeAdjustment(player, { amount: -300 }))).toMatchObject({
      balanceAfter: 0,
    });
  });
});

// [test:wallet/fr-016#1]
describe("The transactions for an administrator", () => {
  it("are there for an active, a blocked and a deleted account, and then without the reason", async () => {
    const player = await platform.createPlayer();
    const adjustment = describeAdjustment(player);
    await adjust(adjustment);
    const correction = {
      kind: "admin_adjustment",
      key: adjustment.key,
      at: platform.clock().toISOString(),
      currency: "beads",
      amount: 500,
      balanceAfter: 1500,
      reference: { type: "command", id: adjustment.key.replace("admin:", "") },
      administratorId: MARA.administratorId,
      reason: REASON,
    };
    const active = await search({ accountId: player });
    expect(active.entries).toEqual([
      { ...correction, id: expect.any(String) },
      expect.objectContaining({ kind: "starting_grant", reason: null, administratorId: null }),
    ]);
    await platform.block(player);
    expect(await search({ accountId: player })).toEqual(active);
    await close(player);
    const { entries } = await search({ accountId: player });
    expect(entries).toMatchObject([
      { kind: "account_closure", amount: -1500, balanceAfter: 0 },
      { ...correction, reason: null },
      { kind: "starting_grant" },
    ]);
    expect(
      await platform.run((tx) =>
        platform.wallet.transactionsForAdmin(tx, { accountId: randomUUIDv7() }),
      ),
    ).toEqual({ status: "refused", code: "not_found" });
  });

  it("can be limited to days in UTC, a kind and a session", async () => {
    const player = await platform.createPlayer();
    const day = Date.parse("2027-03-10T00:00:00.000Z");
    const stakes = [];
    for (const [amount, instant] of [
      [1, day - 1],
      [2, day],
      [3, day + DAY_MS - 1],
      [4, day + DAY_MS],
    ] as const) {
      platform.clock.moveTo(new Date(instant));
      const stake = describeStake(player, amount);
      stakes.push(stake);
      await platform.post(stake);
    }
    const read = async (options: Partial<Search>) =>
      (await search({ accountId: player, ...options })).entries.map(({ amount }) => amount);
    expect(await read({ from: "2027-03-10", to: "2027-03-10" })).toEqual([-3, -2]);
    expect(await read({ from: "2027-03-10" })).toEqual([-4, -3, -2]);
    expect(await read({ to: "2027-03-09", kind: "session_stake" })).toEqual([-1]);
    expect(await read({ kind: "starting_grant" })).toEqual([1000]);
    expect(await read({ referenceId: stakes[2]?.reference.id })).toEqual([-3]);
  });

  // [test:wallet/fr-016-paging#1]
  it("have both amounts of an exchange on the page that it ends", async () => {
    const player = await platform.createPlayer();
    await platform.post(describePayout(player, 7));
    await platform.post(describeStitches(player, 100));
    await platform.post(describeExchange(player, { stitches: 100, beads: 10 }));
    for (let amount = 1; amount <= 49; amount += 1) {
      await platform.post(describePayout(player, amount));
    }
    const first = await search({ accountId: player });
    expect(first.entries).toHaveLength(51);
    expect(new Set(first.entries.map(({ id }) => id)).size).toBe(50);
    expect(first.entries.slice(-2)).toMatchObject([
      { kind: "exchange", currency: "stitches", amount: -100, balanceAfter: 0 },
      { kind: "exchange", currency: "beads", amount: 10, balanceAfter: 1017 },
    ]);
    const second = await search({ accountId: player, after: first.next ?? 0 });
    expect(second.entries.map(({ kind }) => kind)).toEqual([
      "reward_bundle",
      "session_payout",
      "starting_grant",
    ]);
    expect(second.next).toBeNull();
  });
});

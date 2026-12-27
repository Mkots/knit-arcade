import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { describeStake, startWallet, type TestWallet } from "./fixture.ts";

let platform: TestWallet;
beforeAll(async () => {
  platform = await startWallet();
});
afterAll(() => platform[Symbol.asyncDispose]());

const refill = (player: string, key: string = randomUUID()) =>
  platform.request("POST", "/v1/wallet/refill", { player, key });
const readWallet = async (player: string) =>
  (await platform.request("GET", "/v1/wallet", { player })).body;
const refusal = (code: string, details?: object) => ({
  status: 409,
  body: { error: expect.objectContaining({ code, ...(details && { details }) }) },
});

// [test:wallet/fr-010#2]
describe("A refill", () => {
  it.each([
    [9, 491],
    [0, 500],
  ])("raises %i beads by %i to 500", async (beads, added) => {
    const player = await platform.createPlayerWith(beads);
    expect(await readWallet(player)).toEqual({
      beads,
      stitches: 0,
      refill: { state: "available", belowBeads: 10, fillsUpTo: 500, nextAt: null },
    });
    const key = randomUUID();
    const answer = await refill(player, key);
    expect(answer).toMatchObject({
      status: 200,
      body: { added, beads: 500, transactionId: expect.any(String) },
    });
    expect(answer.headers.get("idempotent-replay")).toBeNull();
    expect(answer.headers.get("cache-control")).toBe("private, no-store");
    expect((await platform.readLedger(player)).at(-1)).toMatchObject({
      kind: "daily_refill",
      amount: added,
      balance: 500,
    });

    // The answer was lost, and the balance has changed since.
    await platform.post(describeStake(player, 500));
    const repeated = await refill(player, key);
    expect(repeated).toMatchObject({ status: 200, body: Object(answer.body) });
    expect(repeated.headers.get("idempotent-replay")).toBe("true");
    expect(await platform.balances(player)).toMatchObject({ beads: 0 });
  });

  it("is refused with 10 beads, and says below which balance it is possible", async () => {
    const player = await platform.createPlayerWith(10);
    expect(await refill(player)).toMatchObject(
      refusal("refill_balance_sufficient", { belowBeads: 10 }),
    );
    expect(await readWallet(player)).toMatchObject({ refill: { state: "balance_sufficient" } });
    expect(await platform.balances(player)).toMatchObject({ beads: 10 });
  });

  it("is refused while a paid session is open", async () => {
    const player = await platform.createPlayerWith(0);
    await platform.run((tx) => platform.openSession(tx, player));
    expect(await refill(player)).toMatchObject(refusal("refill_open_session"));
    expect(await readWallet(player)).toMatchObject({ refill: { state: "open_session" } });
    await platform.endSession(player);
    expect(await refill(player)).toMatchObject({ status: 200 });
  });

  it("is refused for a guest, for a blocked player and without a key", async () => {
    expect(await platform.request("POST", "/v1/wallet/refill")).toMatchObject({
      status: 401,
      body: { error: { code: "sign_in_required" } },
    });
    const player = await platform.createPlayerWith(0);
    expect(await refill(player, "again")).toMatchObject({
      status: 400,
      body: { error: { code: "invalid_request" } },
    });
    await platform.block(player);
    expect(await refill(player)).toMatchObject({
      status: 403,
      body: { error: { code: "account_blocked" } },
    });
    expect(await platform.balances(player)).toMatchObject({ beads: 0 });
  });
});

/** Starts a session as its module will: the account first, and then the charge. */
const startSession = (player: string) =>
  platform.run(async (tx) => {
    await platform.accounts.requireActiveAccount(tx, player);
    await platform.wallet.post(tx, describeStake(player, 10));
    await platform.openSession(tx, player);
  });

// [test:wallet/fr-010-race#2]
describe("A refill and a stake of 10 at the same time, with 10 beads", () => {
  it.each([
    ["the refill first", "refill_balance_sufficient", [refill, startSession]],
    ["the session first", "refill_open_session", [startSession, refill]],
  ] as const)("starts the session and refuses the refill: %s", async (_, code, operations) => {
    const player = await platform.createPlayerWith(10);
    const isHeld = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const holding = platform.run(async (tx) => {
      await platform.accounts.lockAccount(tx, player);
      isHeld.resolve();
      await release.promise;
    });
    await isHeld.promise;
    const results: Promise<unknown>[] = [];
    for (const [index, operation] of operations.entries()) {
      // PostgreSQL serves them in the order in which they started to wait.
      results.push(operation(player));
      await platform.untilWaiting(index + 1);
    }
    release.resolve();
    await holding;
    const refused = (await Promise.all(results)).find((result) => result !== undefined);
    expect(refused).toMatchObject(refusal(code));
    expect(await platform.balances(player)).toMatchObject({ beads: 0 });
  });
});

// [test:wallet/fr-011#1]
it("refuses a second refill on the same day with the next instant", async () => {
  const player = await platform.createPlayerWith(5);
  const nextAt = new Date(Math.ceil(platform.clock().getTime() / 86_400_000) * 86_400_000);
  expect(await refill(player)).toMatchObject({ status: 200 });
  await platform.post(describeStake(player, 500));
  const refused = await refill(player);
  expect(refused).toMatchObject(refusal("refill_used_today", { nextAt: nextAt.toISOString() }));
  expect(await readWallet(player)).toMatchObject({
    beads: 0,
    refill: { state: "used_today", nextAt: nextAt.toISOString() },
  });
  expect(await platform.balances(player)).toMatchObject({ beads: 0 });
});

// [test:wallet/fr-011-midnight#1]
it("gives a refill at 23:59:59.999 and another one at 00:00:00.000 UTC", async () => {
  const player = await platform.createPlayerWith(0);
  platform.clock.moveTo(new Date("2027-01-31T23:59:59.999Z"));
  expect(await refill(player)).toMatchObject({ status: 200 });
  await platform.post(describeStake(player, 500));
  expect(await refill(player)).toMatchObject(
    refusal("refill_used_today", { nextAt: "2027-02-01T00:00:00.000Z" }),
  );
  platform.clock.moveBy(1);
  expect(await refill(player)).toMatchObject({ status: 200 });
  const refills = (await platform.readLedger(player)).filter(({ kind }) => kind === "daily_refill");
  expect(refills.map(({ key }) => key)).toEqual([
    `refill:${player}:2027-01-31`,
    `refill:${player}:2027-02-01`,
  ]);
});

// [test:wallet/fr-011-concurrent#1]
it("gives one of two refills that arrive at the same time with different keys", async () => {
  const player = await platform.createPlayerWith(0);
  const release = await platform.holdWallet(player);
  const refills = [refill(player), refill(player)];
  await platform.untilWaiting(2);
  await release();
  const answers = await Promise.all(refills);
  expect(answers.filter(({ status }) => status === 200)).toHaveLength(1);
  expect(answers.find(({ status }) => status === 409)).toMatchObject(refusal("refill_used_today"));
  expect(await platform.balances(player)).toMatchObject({ beads: 500 });
});

it("logs a refusal with its code and kind, and without the balance", async () => {
  const player = await platform.createPlayerWith(77);
  await refill(player);
  const line = platform
    .logs()
    .split("\n")
    .findLast((each) => each.includes("operation refused"));
  const { requestId, code, kind, ...others } = JSON.parse(line ?? "{}");
  expect({ code, kind }).toEqual({ code: "refill_balance_sufficient", kind: "daily_refill" });
  expect(requestId).toEqual(expect.any(String));
  // Exactly these fields, so nothing else can carry the balance.
  expect(others).toEqual({
    level: 30,
    time: expect.any(Number),
    pid: expect.any(Number),
    hostname: expect.any(String),
    msg: "operation refused",
  });
});

import { randomUUID, randomUUIDv7 } from "node:crypto";

import type { Database } from "@knit-arcade/database";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { describeCharge } from "./charge.ts";
import { startTestDatabase } from "./test-database.ts";

const chargedAt = new Date("2026-12-27T12:00:00.000Z");
const at = (seconds: number) => new Date(chargedAt.getTime() + seconds * 1000);

const running = {
  state: "active",
  started_at: at(2),
  instance_id: randomUUID(),
  module_version: "1.4.2",
  lease_until: at(62),
};
const settled = {
  ...running,
  state: "settled",
  ended_at: at(90),
  result_id: randomUUID(),
  result_digest: Buffer.alloc(32),
  outcome: "defeated",
  score: 1728,
  performance: 720,
  continues_applied: 0,
  duration_ms: 84_200,
  metrics: "{}",
  spend: 50,
  payout: 54,
  effects: "{}",
};
const refunded = {
  state: "refunded",
  ended_at: at(120),
  refund_reason: "not_started",
  refund_amount: 50,
};
const offer = { offer_number: 1, offer_until: at(90) };

let server: Awaited<ReturnType<typeof startTestDatabase>>;
let database: Database;

beforeAll(async () => {
  server = await startTestDatabase();
  ({ database } = server);
});
afterAll(() => server[Symbol.asyncDispose]());

const insert = (change: object, accountId: string = randomUUIDv7()) =>
  database
    .insertInto("platform.game_session")
    .values({ ...describeCharge(accountId, chargedAt), ...change })
    .returning(["id", "account_id"])
    .executeTakeFirstOrThrow();

describe("The table of paid sessions", () => {
  it.each([
    ["charged", {}],
    ["active", running],
    ["active with a bought continue", { ...running, ...offer }],
    ["waiting for a continue", { ...running, ...offer, state: "awaiting_continue" }],
    ["settled", settled],
    ["refunded before the start", refunded],
    ["refunded after the start", { ...running, ...refunded, refund_reason: "lease_expired" }],
    ["cancelled", { ...refunded, refund_reason: "player_cancelled", cancel_key: randomUUID() }],
  ])("accepts a session that is %s", async (_, change) => {
    await expect(insert(change)).resolves.toBeDefined();
  });

  it.each([
    ["another stake", { stake: 30 }],
    ["an unknown state", { state: "paused" }],
    ["a start while it is charged", { ...running, state: "charged" }],
    ["no instance while it is active", { ...running, instance_id: null }],
    ["a lease beyond 900 seconds", { ...running, lease_until: at(901) }],
    ["half of an offer", { ...running, offer_number: 1 }],
    ["no offer to wait for", { ...running, state: "awaiting_continue" }],
    ["an offer after its end", { ...settled, ...offer }],
    ["a result without a payout", { ...settled, payout: null }],
    ["a result before its end", { ...settled, state: "active", ended_at: null }],
    ["a score above the limit", { ...settled, score: 100_001 }],
    ["a performance above 1000", { ...settled, performance: 1001 }],
    ["both ends", { ...settled, refund_reason: "lease_expired", refund_amount: 50 }],
    ["a refund without an amount", { ...refunded, refund_amount: null }],
    [
      "a cancellation after the start",
      { ...running, ...refunded, refund_reason: "player_cancelled" },
    ],
    ["a cancellation without its key", { ...refunded, refund_reason: "player_cancelled" }],
  ])("refuses a session with %s", async (_, change) => {
    await expect(insert(change)).rejects.toThrow("violates check constraint");
  });

  it("has at most one open session for each account, and one for each key", async () => {
    const first = await insert({});
    await expect(insert({}, first.account_id)).rejects.toThrow("game_session_one_open");
    await expect(insert(settled, first.account_id)).resolves.toBeDefined();

    const key = randomUUID();
    const { account_id: accountId } = await insert({ ...settled, start_key: key });
    await expect(insert({ start_key: key }, accountId)).rejects.toThrow("start_key");
  });

  it.each([
    ["settled", settled],
    ["refunded", refunded],
  ])("never changes a session that is %s", async (_, change) => {
    const { id } = await insert(change);
    const update = (values: object) =>
      database.updateTable("platform.game_session").set(values).where("id", "=", id).execute();
    await expect(update({ lease_sequence: 1 })).rejects.toThrow("has already ended");
    await expect(update({ ...refunded, state: "refunded" })).rejects.toThrow("has already ended");
  });

  it("records a refused report once, however often it is repeated", async () => {
    const { id } = await insert(refunded);
    const record = () =>
      database
        .insertInto("platform.game_session_report")
        .values({
          id: randomUUIDv7(),
          session_id: id,
          kind: "result",
          instance_id: null,
          code: "session_closed",
          body: "{}",
          received_at: at(130),
        })
        .onConflict((conflict) => conflict.doNothing())
        .executeTakeFirst();
    expect((await record()).numInsertedOrUpdatedRows).toBe(1n);
    expect((await record()).numInsertedOrUpdatedRows).toBe(0n);
  });
});

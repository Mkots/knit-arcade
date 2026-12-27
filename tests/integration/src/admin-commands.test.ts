import { randomUUID } from "node:crypto";

import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type Administration,
  createTournaments,
  describeAnswer,
  readAuditPage,
  startAdministration,
} from "./admin-support.ts";
import { readError } from "./platform-stand-ins.ts";

const tournaments = createTournaments();
let platform: Administration;
let player: string;

beforeAll(async () => {
  const { cancelTournament } = tournaments;
  platform = await startAdministration({ operations: { cancelTournament } });
});
beforeEach(async () => {
  ({ id: player } = await platform.createPlayer());
});
afterAll(async () => platform[Symbol.asyncDispose]());

const command = async (path: string, body: object = {}, key?: string) =>
  platform.callAs().command(path, body, key);
const adjust = async (amount: number, key?: string, reason = {}) =>
  command(`/players/${player}/adjustments`, { currency: "beads", amount, ...reason }, key);
const readEntries = async (target = player) =>
  (await readAuditPage(platform, `?targetId=${target}`)).entries;
const countKeys = async (key: string) => {
  const { rows } = await sql`select from platform.admin_command where key = ${key}`.execute(
    platform.database,
  );
  return rows.length;
};

describe("Block, adjustment and cancelling", () => {
  // [test:content-management/fr-015#1]
  it("work once, with a reason", async () => {
    const endsAt = new Date(platform.now().getTime() + 86_400_000).toISOString();
    const blocked = await command(`/players/${player}/block`, { endsAt });
    expect(blocked).toMatchObject({ status: 200, body: { state: "blocked", endsAt } });
    const unblocked = await command(`/players/${player}/unblock`);
    expect(unblocked).toMatchObject({ status: 200, body: { state: "active", endsAt: null } });

    const key = randomUUID();
    const first = await adjust(500, key);
    expect(first).toMatchObject({ status: 200, body: { currency: "beads", balanceAfter: 1500 } });
    expect(first.headers.get("idempotent-replay")).toBeNull();
    platform.advance(60_000);
    const second = await adjust(500, key.toUpperCase());
    expect(second.body).toEqual(first.body);
    expect(second.headers.get("idempotent-replay")).toBe("true");
    expect(await platform.balances(player)).toMatchObject({ beads: 1500 });

    const tournament = tournaments.newTournament();
    const cancelled = await command(`/tournaments/${tournament}/cancel`);
    expect(cancelled).toMatchObject({
      status: 200,
      body: { state: "cancelled", returnedEntries: 10 },
    });
    expect(describeAnswer(await command(`/tournaments/${tournament}/cancel`))).toBe(
      "409 tournament_is_over",
    );
    const entries = await readEntries();
    expect(entries.map(({ action }) => action)).toEqual([
      "wallet.adjust",
      "player.unblock",
      "player.block",
    ]);
  });

  // [test:content-management/fr-015-twice#1]
  it("have one effect if the same command arrives twice at the same time", async () => {
    const key = randomUUID();
    const answers = await platform.database.transaction().execute(async (tx) => {
      await platform.wallet.lockWallets(tx, [player]);
      const both = Promise.all([adjust(500, key), adjust(500, key)]);
      await vi.waitFor(async () => {
        const { rows } = await sql`
          select from pg_stat_activity
          where datname = current_database() and wait_event_type = 'Lock'`.execute(
          platform.database,
        );
        expect(rows).toHaveLength(2);
      });
      return { both };
    });
    const [one, other] = await answers.both;
    expect(one).toMatchObject({ status: 200, body: { balanceAfter: 1500 } });
    expect(other?.body).toEqual(one?.body);
    expect(await platform.balances(player)).toMatchObject({ beads: 1500 });
    expect(await readEntries()).toHaveLength(1);
  });

  // [test:content-management/fr-015-unavailable#1]
  it("leave no trace if they are not possible for the moment, and succeed later with the same key", async () => {
    const [key, tournament] = [randomUUID(), tournaments.newTournament()];
    tournaments.setAvailable(false);
    try {
      const failed = await command(`/tournaments/${tournament}/cancel`, {}, key);
      expect(describeAnswer(failed)).toBe("503 unavailable");
    } finally {
      tournaments.setAvailable(true);
    }
    expect(await countKeys(key)).toBe(0);
    expect(await readEntries(tournament)).toEqual([]);

    const repeated = await command(`/tournaments/${tournament}/cancel`, {}, key);
    expect(repeated).toMatchObject({ status: 200, body: { returnedEntries: 10 } });
    expect(repeated.headers.get("idempotent-replay")).toBeNull();
    expect((await command(`/tournaments/${tournament}/cancel`, {}, key)).body).toEqual(
      repeated.body,
    );
    expect(await readEntries(tournament)).toHaveLength(1);
  });

  it.each([
    [9, "too_short"],
    [501, "too_long"],
  ])("are refused with a reason of %i characters", async (length, code) => {
    const key = randomUUID();
    const answer = await adjust(1, key, { reason: ` ${"x".repeat(length)} ` });
    expect(describeAnswer(answer)).toBe("400 invalid_request");
    expect(readError(answer.body).details).toMatchObject({ reasons: [{ field: "reason", code }] });
    expect(await countKeys(key)).toBe(0);
    expect(await platform.balances(player)).toMatchObject({ beads: 1000 });
  });

  it.each([10, 500])("work with a reason of %i characters", async (length) => {
    const reason = "x".repeat(length);
    expect((await adjust(1, undefined, { reason: ` ${reason} ` })).status).toBe(200);
    expect(await readEntries()).toMatchObject([{ reason }]);
  });
});

describe("A refusal of the owner", () => {
  it("is final for its key, and is in the audit", async () => {
    const key = randomUUID();
    const refused = await adjust(-1001, key);
    expect(describeAnswer(refused)).toBe("409 insufficient_balance");
    expect(readError(refused.body).message).toBe("The player has 1000 beads");
    await adjust(500);
    const repeated = await adjust(-1001, key);
    expect(describeAnswer(repeated)).toBe("409 insufficient_balance");
    expect(repeated.headers.get("idempotent-replay")).toBe("true");
    expect(await platform.balances(player)).toMatchObject({ beads: 1500 });
    const entries = await readEntries();
    expect(entries.map(({ result }) => result)).toEqual(["done", "insufficient_balance"]);
  });

  it("does not tell the balance to somebody who may not read it", async () => {
    const answer = await platform
      .callAs(["wallets.adjust"])
      .command(`/players/${player}/adjustments`, { currency: "beads", amount: -1001 });
    expect(readError(answer.body).message).not.toContain("1000");
  });

  it("names the field whose limit was missed", async () => {
    const tooMuch = await adjust(10_001);
    expect(readError(tooMuch.body)).toMatchObject({
      code: "invalid_request",
      details: { reasons: [{ field: "amount", code: "out_of_range" }] },
    });
    const past = await command(`/players/${player}/block`, { endsAt: "2020-01-01T00:00:00.000Z" });
    expect(readError(past.body).details).toMatchObject({ reasons: [{ field: "endsAt" }] });
  });

  it("answers for nobody, for a player without a block, and for a deleted one", async () => {
    expect(describeAnswer(await command(`/players/${player}/unblock`))).toBe("409 not_blocked");
    expect(describeAnswer(await command(`/players/${randomUUID()}/block`, { endsAt: null }))).toBe(
      "404 not_found",
    );
    expect(describeAnswer(await command("/players/otter/unblock"))).toBe("404 not_found");
  });
});

it("refuses a key that belongs to another request or another administrator", async () => {
  const key = randomUUID();
  await adjust(500, key);
  expect(describeAnswer(await adjust(501, key))).toBe("409 idempotency_conflict");
  const jonas = platform.callAs(undefined, { sub: randomUUID(), name: "Jonas" });
  const path = `/players/${player}/adjustments`;
  const other = await jonas.command(path, { currency: "beads", amount: 500 }, key);
  expect(describeAnswer(other)).toBe("409 idempotency_conflict");
  expect(await platform.balances(player)).toMatchObject({ beads: 1500 });
  expect((await adjust(500, key)).status).toBe(200);
});

it("needs a key", async () => {
  const path = `/internal/v1/admin/players/${player}/adjustments`;
  const body = { currency: "beads", amount: 500, reason: "Without any key" };
  expect(describeAnswer(await platform.callAs().send("POST", path, body))).toBe(
    "400 invalid_request",
  );
});

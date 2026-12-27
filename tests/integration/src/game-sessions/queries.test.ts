import { randomUUID } from "node:crypto";

import {
  hasOpenSessions,
  settledSessionCount,
  settledSessions,
} from "@knit-arcade/api/game-sessions";
import type { Database } from "@knit-arcade/database";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { describeCharge } from "./charge.ts";
import { SECOND, startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
afterAll(() => platform[Symbol.asyncDispose]());

/** A page of sessions, which has to be there. */
async function searchSessions(accountId: string, more: object = {}) {
  const page = await platform.run((tx) => platform.sessionsForAdmin(tx, { accountId, ...more }));
  if (page.status !== "found") throw new Error("There is no such player");
  return page;
}

const MIDNIGHT = new Date("2027-02-01T00:00:00.000Z");

/** Settled sessions that were charged at the given instants, without their value. */
async function insertSettled(database: Database, accountId: string, instants: readonly Date[]) {
  const rows = instants.map((instant) => ({
    ...describeCharge(accountId, instant),
    state: "settled",
    started_at: instant,
    instance_id: accountId,
    module_version: "1.0.0",
    lease_until: instant,
    ended_at: instant,
    result_id: accountId,
    result_digest: Buffer.alloc(32),
    outcome: "completed",
    score: 1,
    performance: 1,
    continues_applied: 0,
    duration_ms: 1,
    metrics: "{}",
    spend: 50,
    payout: 0,
    effects: "{}",
  }));
  await database.insertInto("platform.game_session").values(rows).execute();
}

describe("The question for open sessions", () => {
  it("finds them by account, tournament and charge", async () => {
    const { player, id, server } = await platform.startPlaying();
    const now = platform.clock();
    const later = new Date(now.getTime() + 1);
    const ask = (search: Parameters<typeof hasOpenSessions>[1]) =>
      platform.run((tx) => hasOpenSessions(tx, { accountId: player, ...search }));
    expect(await ask({})).toBe(true);
    expect(await ask({ chargedBefore: now })).toBe(false);
    expect(await ask({ chargedBefore: later })).toBe(true);
    expect(await ask({ tournamentId: id })).toBe(false);
    await server.result();
    expect(await ask({ chargedBefore: later })).toBe(false);
  });

  it("waits for a start that has not committed at midnight", async () => {
    const player = await platform.createPlayer();
    platform.clock.moveTo(new Date(MIDNIGHT.getTime() - 1));
    // The start has its instant and waits for the wallet.
    const letGo = await platform.holdWallet(player);
    const start = platform.ask(player);
    await platform.untilWaiting(1);
    platform.clock.moveTo(MIDNIGHT);
    const isOpen = platform.run((tx) => hasOpenSessions(tx, { chargedBefore: MIDNIGHT }));
    await platform.untilWaiting(2);
    await letGo();
    expect((await start).status).toBe(201);
    expect(await isOpen).toBe(true);
  });
});

describe("The settled sessions", () => {
  it("are read in pages of 500 in the order of their charges, and counted", async () => {
    const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
    const start = Date.parse("2027-01-31T23:59:00.000Z");
    // Each two of them have the same instant. The last one belongs to February.
    const instants = Array.from(
      { length: 602 },
      (_, index) => new Date(start + Math.floor(index / 2) * 200),
    );
    await insertSettled(platform.database, player, instants);
    await insertSettled(platform.database, other, [new Date(start)]);

    const first = await platform.run((tx) => settledSessions(tx, { accountId: player }));
    const after = first.at(-1);
    if (after === undefined) throw new Error("The first page is empty");
    const second = await platform.run((tx) => settledSessions(tx, { accountId: player, after }));
    expect([first.length, second.length]).toEqual([500, 102]);
    const all = [...first, ...second];
    expect(new Set(all.map(({ gameSessionId }) => gameSessionId)).size).toBe(602);
    expect(all.map(({ chargedAt }) => chargedAt)).toEqual(instants);
    expect(await platform.run((tx) => settledSessionCount(tx, player))).toBe(602);

    const count = async (search: Parameters<typeof settledSessions>[1]) =>
      (await platform.run((tx) => settledSessions(tx, search))).length;
    const window = { chargedFrom: new Date(start + 200), chargedBefore: new Date(start + 600) };
    expect(await count({ accountId: player, ...window })).toBe(4);
    expect(await count({ accountId: player, seasonId: "2027-02" })).toBe(2);
    expect(await count({ accountId: other, seasonId: "2027-01" })).toBe(1);
    expect(await count({ accountId: other, seasonId: "2027-02" })).toBe(0);
  });
});

describe("The sessions for an administrator", () => {
  it("have everything about value, and are found by day and game", async () => {
    const chargedAt = new Date("2027-03-20T23:59:59.999Z");
    platform.clock.moveTo(chargedAt);
    const { player, id, server } = await platform.startPlaying();
    await server.askForOffer(1);
    await platform.buyContinue(player, id, 1);
    platform.clock.moveBy(60 * SECOND);
    await server.result({ continuesApplied: 1 });
    const cancelled = await platform.start(player);
    await platform.cancel(player, cancelled.session.id);

    const search = (more: object) => searchSessions(player, more);
    const instant = "2027-03-21T00:00:59.999Z";
    const all = await search({});
    expect(all).toEqual({
      status: "found",
      entries: [
        expect.objectContaining({
          state: "refunded",
          refund: 50,
          failure: "player_cancelled",
          payout: null,
        }),
        {
          id,
          gameId: "meteor-rush",
          tournamentId: null,
          state: "settled",
          stake: 50,
          continuesPaid: 1,
          continuesApplied: 1,
          chargedAt: chargedAt.toISOString(),
          startedAt: chargedAt.toISOString(),
          endedAt: instant,
          outcome: "defeated",
          score: 1728,
          performance: 720,
          payout: 54,
          refund: null,
          failure: null,
        },
      ],
      next: null,
    });
    const find = async (more: object) => (await search(more)).entries.map((entry) => entry.state);
    expect(await find({ to: "2027-03-20" })).toEqual(["settled"]);
    expect(await find({ from: "2027-03-21", to: "2027-03-21" })).toEqual(["refunded"]);
    expect(await find({ from: "2027-03-22" })).toEqual([]);
    expect(await find({ gameId: "memory-grid" })).toEqual([]);
  });

  it("come in pages of 50", async () => {
    const player = await platform.createPlayer();
    const start = platform.clock().getTime();
    await insertSettled(
      platform.database,
      player,
      Array.from({ length: 60 }, (_, index) => new Date(start + Math.floor(index / 3))),
    );
    const read = (after?: string) => searchSessions(player, { after });
    const first = await read();
    const second = await read(first.next ?? "");
    expect([first.entries.length, second.entries.length, second.next]).toEqual([50, 10, null]);
    expect(new Set([...first.entries, ...second.entries].map(({ id }) => id)).size).toBe(60);
  });
  it("are refused for an account that never was", async () => {
    const accountId = randomUUID();
    const page = await platform.run((tx) => platform.sessionsForAdmin(tx, { accountId }));
    expect(page).toEqual({ status: "refused", code: "not_found" });
  });
});

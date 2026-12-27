import { randomUUIDv7 } from "node:crypto";

import { isFinalized, loyaltyMultiplier, seasonResults } from "@knit-arcade/api/seasons";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { expectWaiting, startClosing, type TestClosing } from "./season-fixture.ts";

let seasons: TestClosing;

beforeAll(async () => {
  seasons = await startClosing("season-closing");
});
afterAll(() => seasons[Symbol.asyncDispose]());
beforeEach(() => seasons.startAt("2027-01-20T00:00:00.000Z"));

const FEBRUARY = "2027-02-01T00:00:00.000Z";
const at = (instant: string) => ({ reachedAt: `2027-01-${instant}` });
const ask = <Answer>(question: (tx: Transaction) => Promise<Answer>) =>
  seasons.inTransaction(question);

describe("A season closes", () => {
  // [test:seasons/fr-005#1]
  it("when its sessions, tournaments and consequences are done, one after the other", async () => {
    await seasons.addPlayer({ xp: 100 });
    await seasons.restartAt("2027-01-31T23:59:59.999Z");
    await seasons.closing.close();
    // Nobody asks before the end.
    expect(seasons.asked).toEqual([]);
    expect(await seasons.readSeason("2027-01")).toEqual({ finalizedAt: null, waitingFor: null });

    await seasons.restartAt(FEBRUARY);
    const all = ["sessions", "tournaments", "events"];
    for (const name of all) seasons.open.add(name);
    for (const [index, name] of all.entries()) {
      seasons.asked.length = 0;
      await seasons.closing.close();
      expect(seasons.asked).toEqual(all.slice(0, index + 1));
      expect(await seasons.readSeason("2027-01")).toEqual({ finalizedAt: null, waitingFor: name });
      expect(await seasons.readResults("2027-01")).toEqual([]);
      seasons.open.delete(name);
    }
    await seasons.closing.close();
    expect(await seasons.readSeason("2027-01")).toEqual({
      finalizedAt: new Date(FEBRUARY),
      waitingFor: null,
    });
    expect(await seasons.readResults("2027-01")).toHaveLength(1);
  });

  // [test:seasons/fr-006#1]
  it("by itself within a minute", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    try {
      seasons.closing.start();
      await seasons.restartAt(FEBRUARY);
      let seconds = 0;
      // Only the interval jumps. PostgreSQL needs real time in between.
      while ((await seasons.readSeason("2027-01")).finalizedAt === null && seconds < 60) {
        vi.advanceTimersByTime(1000);
        seconds += 1;
        await new Promise((resolve) => {
          setTimeout(resolve, 100);
        });
      }
      expect((await seasons.readSeason("2027-01")).finalizedAt).toEqual(new Date(FEBRUARY));
    } finally {
      await seasons.closing.stop();
      vi.useRealTimers();
    }
  });

  // [test:seasons/fr-006-order#1]
  it("before the next one, after a stop from 20 January to 3 March", async () => {
    const player = await seasons.addPlayer(
      { xp: 5000 },
      { xp: 200, seasonId: "2027-02", reachedAt: "2027-02-02T00:00:00.000Z" },
    );
    seasons.clock.moveTo(new Date("2027-03-03T00:00:00.000Z"));
    seasons.open.add("events");
    await seasons.closing.close();
    // February has to wait for January, whatever is open in it.
    expect(seasons.asked).toEqual(["sessions", "tournaments", "events"]);
    expect(await seasons.readSeason("2027-02")).toEqual({ finalizedAt: null, waitingFor: null });

    seasons.open.clear();
    await seasons.closing.close();
    const announcements = await seasons.readAnnouncements();
    expect(announcements.map(({ payload, occurredAt }) => [payload.seasonId, occurredAt])).toEqual([
      ["2027-01", new Date("2027-01-31T23:59:59.999Z")],
      ["2027-02", new Date("2027-02-28T23:59:59.999Z")],
    ]);
    expect(await seasons.readResults("2027-02")).toMatchObject([{ accountId: player, xp: 200 }]);
    expect((await seasons.readSeason("2027-03")).finalizedAt).toBeNull();
  });
});

describe("The result of a player", () => {
  // [test:seasons/fr-007#1]
  it("has level, XP and a place without a gap or a repetition", async () => {
    const third = await seasons.addPlayer({ xp: 1 });
    const first = await seasons.addPlayer({ xp: 13_600 });
    const second = await seasons.addPlayer({ xp: 450 });
    await seasons.addPlayer();
    await seasons.addPlayer({ xp: 9000, seasonId: "2027-02" });
    await seasons.restartAt(FEBRUARY);
    await seasons.closing.close();
    const expected = [
      { accountId: first, level: 21, xp: 13_600, place: 1 },
      { accountId: second, level: 3, xp: 450, place: 2 },
      { accountId: third, level: 1, xp: 1, place: 3 },
    ];
    expect(await seasons.readResults("2027-01")).toEqual(expected);
    expect(await ask((tx) => seasonResults(tx, { seasonId: "2027-01" }))).toEqual(expected);
  });

  // [test:seasons/fr-007-equal#1]
  it("has the better place for whoever reached 500 XP a second earlier", async () => {
    const later = await seasons.addPlayer({ xp: 500, ...at("30T10:00:01.000Z") });
    const earlier = await seasons.addPlayer({ xp: 500, ...at("30T10:00:00.000Z") });
    await seasons.restartAt(FEBRUARY);
    await seasons.closing.close();
    expect(await seasons.readResults("2027-01")).toMatchObject([
      { accountId: earlier, place: 1 },
      { accountId: later, place: 2 },
    ]);
  });

  // [test:seasons/fr-008#1]
  it("has no place for a blocked player, and the next one moves up", async () => {
    const players = [
      await seasons.addPlayer({ xp: 900 }),
      await seasons.addPlayer({ xp: 800 }),
      await seasons.addPlayer({ xp: 700 }),
    ];
    const [first, blocked, next] = players;
    seasons.blocked.add(blocked ?? "");
    await seasons.restartAt(FEBRUARY);
    await seasons.closing.close();
    expect(await seasons.readResults("2027-01")).toEqual([
      { accountId: first, level: 4, xp: 900, place: 1 },
      { accountId: next, level: 3, xp: 700, place: 2 },
      { accountId: blocked, level: 4, xp: 800, place: null },
    ]);
    // A block removes the place and not the level.
    expect(await ask((tx) => loyaltyMultiplier(tx, blocked ?? "", "2027-02"))).toMatchObject({
      permille: 1030,
      final: true,
    });
  });
});

/** What everybody else sees of the finalization. */
const readState = async () => ({
  results: (await seasons.readResults("2027-01")).length,
  final: await ask((tx) => isFinalized(tx, "2027-01")),
  announcements: (await seasons.readAnnouncements()).length,
});

describe("The finalization", () => {
  // [test:seasons/fr-009#1]
  it("brings results, multipliers and announcement together", async () => {
    const player = await seasons.addPlayer({ xp: 13_600 });
    await seasons.restartAt("2027-02-01T00:05:00.000Z");
    const written = Promise.withResolvers<void>();
    const commit = Promise.withResolvers<void>();
    const closing = seasons.createClosing({
      publish: async (tx, event) => {
        await seasons.options.publish(tx, event);
        written.resolve();
        await commit.promise;
      },
    });
    const done = closing.close();
    await written.promise;
    // Everything is stored, and nobody sees any of it.
    expect(await readState()).toEqual({ results: 0, final: false, announcements: 0 });
    const multiplier = ask((tx) => loyaltyMultiplier(tx, player, "2027-02"));
    await expectWaiting(seasons.database, 1);
    commit.resolve();
    await done;
    expect(await multiplier).toEqual({ permille: 1200, final: true, level: 21 });
    expect(await readState()).toEqual({ results: 1, final: true, announcements: 1 });
    expect(await seasons.readAnnouncements()).toEqual([
      {
        occurredAt: new Date("2027-01-31T23:59:59.999Z"),
        accountId: null,
        payload: {
          seasonId: "2027-01",
          nextSeasonId: "2027-02",
          finalizedAt: "2027-02-01T00:05:00.000Z",
          participants: 1,
        },
      },
    ]);
    expect(seasons.logs()).toContainEqual(
      expect.objectContaining({ msg: "season finalized", season: "2027-01", participants: 1 }),
    );
  });

  // [test:seasons/fr-009-parallel#1]
  it("happens once with two closings at the same time", async () => {
    await Promise.all([1, 2, 3].map((index) => seasons.addPlayer({ xp: index * 100 })));
    await seasons.restartAt(FEBRUARY);
    const meeting = Promise.withResolvers<void>();
    let waiting = 0;
    // Both have found that nothing is open before one of them begins.
    const events = async () => {
      waiting += 1;
      if (waiting === 2) meeting.resolve();
      await meeting.promise;
      return false;
    };
    const conditions = { ...seasons.options.conditions, events };
    const closings = [0, 1].map(() => seasons.createClosing({ conditions }));
    await Promise.all(closings.map((closing) => closing.close()));
    expect((await seasons.readResults("2027-01")).map(({ place }) => place)).toEqual([1, 2, 3]);
    expect(await seasons.readAnnouncements()).toHaveLength(1);
    expect(seasons.logs().filter(({ msg }) => msg === "season finalized")).toHaveLength(1);
    expect(seasons.logs().filter(({ msg }) => msg === "season close failed")).toEqual([]);
  });

  // [test:seasons/fr-009-empty#1]
  it("also happens for a season in which nobody got XP", async () => {
    const player = await seasons.addPlayer();
    await seasons.restartAt(FEBRUARY);
    await seasons.closing.close();
    expect(await seasons.readResults("2027-01")).toEqual([]);
    expect(await seasons.readAnnouncements()).toMatchObject([{ payload: { participants: 0 } }]);
    expect(await ask((tx) => loyaltyMultiplier(tx, player, "2027-02"))).toEqual({
      permille: 1000,
      final: true,
      level: null,
    });
  });

  it("gives up at a lock after 5 seconds, and the next pass makes up for it", async () => {
    await seasons.addPlayer({ xp: 100 });
    await seasons.restartAt(FEBRUARY);
    let failing: Promise<void> | undefined;
    await seasons.inTransaction(async (tx) => {
      await loyaltyMultiplier(tx, randomUUIDv7(), "2027-02");
      failing = seasons.closing.close();
      await vi.waitFor(
        () =>
          expect(seasons.logs()).toContainEqual(
            expect.objectContaining({ msg: "season close failed", season: "2027-01" }),
          ),
        { timeout: 20_000 },
      );
    });
    await failing;
    expect((await seasons.readSeason("2027-01")).waitingFor).toBe("closing");
    expect(await seasons.readResults("2027-01")).toEqual([]);
    await seasons.closing.close();
    expect((await seasons.readSeason("2027-01")).waitingFor).toBeNull();
    expect(await seasons.readAnnouncements()).toHaveLength(1);
  });
});

const add = (seasonId: string) => sql`
  insert into platform.season_result values (${seasonId}, ${randomUUIDv7()}, 2, 300, 9)`;

describe("Final results", () => {
  // [test:seasons/fr-010#1]
  it("cannot change, and the season is reported as finalized", async () => {
    await seasons.addPlayer({ xp: 100 });
    await seasons.restartAt(FEBRUARY);
    expect(await ask((tx) => isFinalized(tx, "2027-01"))).toBe(false);
    await seasons.closing.close();
    expect(await ask((tx) => isFinalized(tx, "2027-01"))).toBe(true);
    const before = await seasons.readResults("2027-01");

    await expect(add("2027-01").execute(seasons.database)).rejects.toThrow("are final");
    for (const change of ["xp = 1", "level = 60", "place = null", "season_id = '2027-02'"]) {
      const update = sql`update platform.season_result set ${sql.raw(change)}`;
      await expect(update.execute(seasons.database)).rejects.toThrow("are final");
    }
    // XP that appears against all rules moves nobody.
    await seasons.addPlayer({ xp: 5000 });
    await seasons.closing.close();
    expect(await seasons.readResults("2027-01")).toEqual(before);
    expect(await seasons.readAnnouncements()).toHaveLength(1);
  });
});

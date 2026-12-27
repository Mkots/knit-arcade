import { randomUUIDv7 } from "node:crypto";

import { isFinalized, loyaltyMultiplier, seasonResults } from "@knit-arcade/api/seasons";
import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { finalize, startSeasons } from "./season-fixture.ts";

let seasons: Awaited<ReturnType<typeof startSeasons>>;

beforeAll(async () => {
  seasons = await startSeasons("season-multiplier");
});
afterAll(() => seasons[Symbol.asyncDispose]());
beforeEach(() => seasons.startAt("2027-01-20T00:00:00.000Z"));

const multiplierOf = (accountId: string, seasonId: string) =>
  seasons.inTransaction((tx) => loyaltyMultiplier(tx, accountId, seasonId));

const NOT_FINAL = { permille: 1000, final: false, level: null };
const WITHOUT_RESULT = { permille: 1000, final: true, level: null };

describe("The loyalty multiplier", () => {
  // [test:seasons/fr-012#1]
  it("is 1000 and final for everybody in the first season of the platform", async () => {
    expect(await multiplierOf(randomUUIDv7(), "2027-01")).toEqual(WITHOUT_RESULT);
    // The end of the season changes nothing.
    await seasons.restartAt("2027-02-01T00:00:00.000Z");
    expect(await multiplierOf(randomUUIDv7(), "2027-01")).toEqual(WITHOUT_RESULT);
  });

  // [test:seasons/fr-012-gap#1]
  it("is 1000 in March after level 40 in January and no XP in February", async () => {
    const accountId = randomUUIDv7();
    await seasons.restartAt("2027-03-10T00:00:00.000Z");
    await seasons.finalize("2027-01", [{ accountId, level: 40 }]);
    await seasons.finalize("2027-02", [{ level: 12 }]);
    expect(await multiplierOf(accountId, "2027-02")).toEqual({
      permille: 1390,
      final: true,
      level: 40,
    });
    expect(await multiplierOf(accountId, "2027-03")).toEqual(WITHOUT_RESULT);
  });

  // [test:seasons/fr-013#1]
  it("is 1000 and not final until the season before is finalized, for all at the same moment", async () => {
    const players = [
      { accountId: randomUUIDv7(), level: 21, permille: 1200 },
      { accountId: randomUUIDv7(), level: 60, permille: 1500 },
    ];
    const newcomer = randomUUIDv7();
    const readAll = () =>
      Promise.all(
        [...players.map(({ accountId }) => accountId), newcomer].map((accountId) =>
          multiplierOf(accountId, "2027-02"),
        ),
      );
    await seasons.restartAt("2027-02-01T00:10:00.000Z");
    expect(await readAll()).toEqual([NOT_FINAL, NOT_FINAL, NOT_FINAL]);

    // The results exist, but the finalization is not committed yet.
    const written = Promise.withResolvers<void>();
    const commit = Promise.withResolvers<void>();
    const closing = seasons.inTransaction(async (tx) => {
      await finalize(tx, "2027-01", players);
      written.resolve();
      await commit.promise;
    });
    await written.promise;
    let answered = 0;
    const reading = [players[0]?.accountId ?? "", players[1]?.accountId ?? "", newcomer].map(
      async (accountId) => {
        const multiplier = await multiplierOf(accountId, "2027-02");
        answered += 1;
        return multiplier;
      },
    );
    await expectWaiting(3);
    expect(answered).toBe(0);
    commit.resolve();
    await closing;

    const final = [
      ...players.map(({ level, permille }) => ({ permille, final: true, level })),
      WITHOUT_RESULT,
    ];
    expect(await Promise.all(reading)).toEqual(final);
    expect(await readAll()).toEqual(final);
  });

  it("holds the finalization back until a grant with a provisional one is committed", async () => {
    await seasons.restartAt("2027-02-01T00:10:00.000Z");
    let closing: Promise<void> | undefined;
    await seasons.inTransaction(async (tx) => {
      expect(await loyaltyMultiplier(tx, randomUUIDv7(), "2027-02")).toEqual(NOT_FINAL);
      closing = seasons.finalize("2027-01", [{ level: 5 }]);
      await expectWaiting(1);
    });
    await closing;
    expect(await seasons.inTransaction((tx) => isFinalized(tx, "2027-01"))).toBe(true);
  });

  it("is not final for a season whose season before nobody knows yet", async () => {
    expect(await multiplierOf(randomUUIDv7(), "2027-06")).toEqual(NOT_FINAL);
  });
});

describe("The results for other modules", () => {
  it("only exist after the finalization, in the order of their places", async () => {
    const [first, second, blocked] = [randomUUIDv7(), randomUUIDv7(), randomUUIDv7()];
    const results = [
      { accountId: blocked, level: 9, xp: 900, place: null },
      { accountId: second, level: 7, xp: 700, place: 2 },
      { accountId: first, level: 8, xp: 800, place: 1 },
    ];
    await seasons.finalize("2027-01", results);
    const search = (options: object) =>
      seasons.inTransaction((tx) => seasonResults(tx, { seasonId: "2027-01", ...options }));
    const [ofBlocked, ofSecond, ofFirst] = results;
    expect(await search({})).toEqual([ofFirst, ofSecond, ofBlocked]);
    expect(await search({ upToPlace: 1 })).toEqual([ofFirst]);
    expect(await search({ accountId: blocked })).toEqual([ofBlocked]);

    await seasons.database
      .insertInto("platform.season_result")
      .values({ season_id: "2027-02", account_id: first, level: 1, xp: 1, place: 1 })
      .execute();
    expect(await search({ seasonId: "2027-02" })).toEqual([]);
    expect(await seasons.inTransaction((tx) => isFinalized(tx, "2027-02"))).toBe(false);
  });
});

/** Waits until this many statements wait for a lock of another transaction. */
async function expectWaiting(count: number): Promise<void> {
  await vi.waitFor(async () => {
    const { rows } = await sql<{ waiting: number }>`
      select count(*)::integer as waiting from pg_stat_activity
      where datname = current_database() and wait_event_type = 'Lock'`.execute(seasons.database);
    expect(rows[0]?.waiting).toBe(count);
  });
}

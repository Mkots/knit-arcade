import { randomUUID } from "node:crypto";

import { ensureSeasons } from "@knit-arcade/api/seasons";
import { boostersSchema } from "@knit-arcade/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { describeAchievement } from "./achievements-fixtures.ts";
import { readTables } from "./identity/start-identity.ts";
import { startWholePlatform, type WholePlatform } from "./season-composed-fixture.ts";
import { describeTournament } from "./tournament-fixtures.ts";

const MIDNIGHT = "2027-02-01T00:00:00.000Z";
const SEASONAL = describeAchievement({ period: { kind: "season" } });

let platform: WholePlatform;
beforeEach(async () => {
  platform = await startWholePlatform();
});
afterEach(() => platform[Symbol.asyncDispose]());

const xpOf = async (player: string, seasonId: string): Promise<number> => {
  const awards = await platform.readAwards(player, seasonId);
  return awards.reduce((sum, { xp }) => sum + xp, 0);
};

/** Does what the loop of the closing does, until January is final. */
const untilFinal = () =>
  vi.waitFor(
    async () => {
      await platform.closing.close();
      expect(await platform.readWaiting("2027-01")).toBe("nothing");
    },
    { timeout: 30_000 },
  );

// [test:seasons/fr-003#1]
it("A player starts and settles a session in February while January is open", async () => {
  platform.outbox.start();
  platform.moveTo("2027-01-31T23:59:00.000Z");
  const [late, player] = [await platform.addPlayer(), await platform.addPlayer()];
  const open = await platform.begin(late);

  platform.moveTo(MIDNIGHT);
  await platform.closing.close();
  expect(await platform.readWaiting("2027-01")).toBe("sessions");
  const { server } = await platform.begin(player);
  platform.clock.moveBy(20_000);
  expect((await server.result()).status).toBe(200);
  await platform.untilDelivered();

  const { season, previous } = await platform.readSeason();
  expect([season.id, previous?.state]).toEqual(["2027-02", "closing"]);
  const february = await platform.readRanking(player);
  expect(february.season).toMatchObject({ id: "2027-02", state: "running" });
  expect(february.entries).toMatchObject([{ place: 1, isOwn: true }]);
  expect(await xpOf(player, "2027-02")).toBeGreaterThan(0);
  expect(await xpOf(player, "2027-01")).toBe(0);
  await platform.closing.close();
  expect(await platform.readWaiting("2027-01")).toBe("sessions");
  // The session of January still counts there.
  await open.server.result();
  await platform.untilDelivered();
  await platform.closing.close();
  expect(await platform.readResults("2027-01")).toMatchObject([
    { accountId: late, place: 1, xp: await xpOf(late, "2027-01") },
  ]);
  expect((await platform.readRanking(player)).entries).toEqual(february.entries);
});

// [test:seasons/fr-004#1]
it("The change of the season resets level, XP and place and nothing else", async () => {
  const { database } = platform;
  platform.outbox.start();
  platform.moveTo("2027-01-31T20:00:00.000Z");
  await platform.define("achievement", describeAchievement());
  const item = await platform.define("item", platform.describeItem());
  const player = await platform.addPlayer({ stitches: 2000 });
  await platform.giveBooster(player, "xp");
  for (let index = 0; index < 4; index += 1) {
    const { server } = await platform.begin(player, { stake: 100 });
    platform.clock.moveBy(20_000);
    await server.result();
  }
  await platform.buy(player, item);
  await database
    .updateTable("platform.player_profile")
    .set({ avatar_item_id: item })
    .where("account_id", "=", player)
    .execute();
  await database
    .insertInto("platform.saved_game")
    .values({
      account_id: player,
      game_id: "meteor-rush",
      revision: 1,
      format_version: 1,
      content: JSON.stringify({ stars: 3 }),
      saved_at: platform.clock(),
    })
    .execute();
  await platform.untilDelivered();
  const old = await platform.readProgression(player);
  expect(old.level).toBeGreaterThan(1);
  expect((await platform.readRanking(player)).own?.place).toBe(1);

  platform.moveTo("2027-01-31T23:59:59.999Z");
  const before = await readTables(database);
  // Otherwise this test would say nothing about them.
  for (const name of [
    "wallet",
    "owned_item",
    "player_profile",
    "achievement_tier",
    "saved_game",
    "player_game_statistics",
    "ledger_transaction",
    "booster",
    "quest",
    "xp_award",
  ]) {
    expect(before.get(name), name).not.toEqual([]);
  }
  const readBoosters = async () => {
    const { xp, loyalty } = boostersSchema.parse(await platform.read("/v1/boosters", player));
    return { xp, loyalty };
  };
  // One day of its own, and one more from what the sessions reached.
  const boosters = await readBoosters();
  expect(boosters.xp?.endsAt).toBe("2027-02-02T20:00:00.000Z");
  platform.moveTo(MIDNIGHT);
  await ensureSeasons(database, platform.clock());
  expect(await platform.readProgression(player)).toMatchObject({
    season: { id: "2027-02" },
    level: 1,
    xp: 0,
  });
  expect((await platform.readRanking(player)).own?.place).toBeNull();
  expect(await readBoosters()).toEqual(boosters);
  expect(await findChanges(before)).toEqual(["season"]);

  await platform.closing.close();
  await platform.untilDelivered();
  expect(await platform.readWaiting("2027-01")).toBe("nothing");
  expect(await findChanges(before)).toEqual([
    // The rankings of games only have the running season.
    "game_best_score",
    "loyalty_correction_run",
    "outbox_delivery",
    "outbox_event",
    "season",
    "season_result",
  ]);
});

async function findChanges(before: ReadonlyMap<string, readonly string[]>): Promise<string[]> {
  const after = await readTables(platform.database);
  return [...after]
    .filter(([name, rows]) => {
      const old = before.get(name)?.toSorted() ?? [];
      return JSON.stringify(rows.toSorted()) !== JSON.stringify(old);
    })
    .map(([name]) => name)
    .toSorted();
}

describe("The closing takes into account", () => {
  // [test:seasons/fr-005-charge#1]
  it("a charge at 23:59:59.900 that is stored at 00:00:00.200", async () => {
    platform.outbox.start();
    const player = await platform.addPlayer();
    platform.moveTo("2027-01-31T23:59:59.900Z");
    const release = await platform.holdWallet(player);
    // It has its instant, and waits for the wallet before its commit.
    const starting = platform.begin(player);
    await platform.untilWaiting(1);
    platform.moveTo("2027-02-01T00:00:00.200Z");
    const closing = platform.closing.close();
    await platform.untilWaiting(2);
    await release();
    const { id, server } = await starting;
    await closing;
    expect(await platform.readWaiting("2027-01")).toBe("sessions");

    platform.moveTo("2027-02-01T00:14:00.000Z");
    expect((await server.result()).status).toBe(200);
    expect((await platform.readSession(player, id)).chargedAt).toBe("2027-01-31T23:59:59.900Z");
    await untilFinal();
    const xp = await xpOf(player, "2027-01");
    expect(xp).toBeGreaterThan(0);
    expect(await xpOf(player, "2027-02")).toBe(0);
    expect(await platform.readResults("2027-01")).toMatchObject([{ accountId: player, xp }]);
  });

  // [test:seasons/fr-005-chain#1]
  it("an achievement of January that is noticed at 00:05 on 1 February", async () => {
    await platform.define("achievement", SEASONAL);
    const player = await platform.addPlayer();
    platform.moveTo("2027-01-31T23:50:00.000Z");
    const { server } = await platform.begin(player, { stake: 100 });
    platform.clock.moveBy(60_000);
    await server.result();
    const own = await xpOf(player, "2027-01");

    platform.moveTo("2027-02-01T00:05:00.000Z");
    await platform.closing.close();
    expect(await platform.readWaiting("2027-01")).toBe("events");
    // The closing asks all the time while one consequence leads to the next one.
    platform.outbox.start();
    await untilFinal();
    const awards = await platform.readAwards(player, "2027-01");
    expect(awards).toContainEqual({
      source: "achievement_tier",
      xp: 100,
      booster: 1000,
      awardedAt: platform.clock(),
    });
    const xp = await xpOf(player, "2027-01");
    expect(xp).toBeGreaterThanOrEqual(own + 100);
    expect(await platform.readResults("2027-01")).toMatchObject([{ xp }]);
    const events = await platform.database
      .selectFrom("platform.outbox_event")
      .select("position")
      .where((query) =>
        query.or([query("name", "=", "xp.awarded"), query("name", "=", "season.finalized")]),
      )
      .select("name")
      .orderBy("position", "desc")
      .execute();
    expect(events[0]?.name).toBe("season.finalized");
  });
});

it("Sale, booster and tournament run across the turn of the month", async () => {
  platform.outbox.start();
  platform.loyalty.start();
  platform.moveTo("2027-01-31T22:00:00.000Z");
  const ending = await platform.define("item", platform.describeItem({ saleEndsAt: MIDNIGHT }));
  const lasting = await platform.define(
    "item",
    platform.describeItem({ saleEndsAt: "2027-02-10T00:00:00.000Z" }),
  );
  const tournament = await platform.define(
    "tournament",
    describeTournament(platform.clock(), { gameIds: ["meteor-rush"], endsAt: MIDNIGHT }),
  );
  platform.moveTo("2027-01-31T23:00:00.000Z");
  const players = [];
  for (let index = 0; index < 3; index += 1) {
    const player = await platform.addPlayer({ sessions: 5, stitches: 4000 });
    await platform.enter(player, tournament);
    players.push(player);
  }
  const [first = "", second = "", third = ""] = players;
  await platform.giveBooster(first, "xp");
  await platform.giveBooster(first, "loyalty");
  const attempt = { stake: 100, tournamentId: tournament };
  for (const [index, player] of [second, third].entries()) {
    const { server } = await platform.begin(player, attempt);
    platform.clock.moveBy(20_000);
    await server.result({ performance: 500 - 100 * index });
  }

  // The last attempt and the last purchase of January.
  platform.moveTo("2027-01-31T23:59:59.900Z");
  const last = await platform.begin(first, attempt);
  const key = randomUUID();
  expect((await platform.buy(first, ending, key)).status).toBe(201);
  platform.moveTo(MIDNIGHT);
  const repeated = await platform.buy(first, ending, key);
  expect(repeated.headers.get("idempotent-replay")).toBe("true");
  expect((await platform.buy(second, ending)).status).toBe(409);
  expect((await platform.buy(second, lasting)).status).toBe(201);

  await platform.tournaments.close();
  await platform.closing.close();
  expect(await platform.readWaiting("2027-01")).toBe("sessions");
  // Somebody else of January begins February with the smallest multiplier.
  const { id, server } = await platform.begin(second, { stake: 100 });
  platform.moveTo("2027-02-01T00:05:00.000Z");
  await server.result();
  const { effects } = await platform.readSession(second, id);
  expect(effects?.loyalty).toMatchObject({ stitches: 100, provisional: true });
  await last.server.result({ performance: 900 });
  await platform.closing.close();
  expect(await platform.readWaiting("2027-01")).toBe("tournaments");

  // The booster of January still counts for a charge in February.
  const boosted = await platform.begin(first, { stake: 100 });
  platform.clock.moveBy(20_000);
  await boosted.server.result();
  expect(await platform.readAwards(first, "2027-02")).toContainEqual(
    expect.objectContaining({ source: "session", booster: 1500 }),
  );

  await platform.tournaments.close();
  await untilFinal();
  expect(await platform.readAnnouncements()).toHaveLength(1);
  const results = await platform.readResults("2027-01");
  expect(results).toHaveLength(3);
  for (const { accountId, xp } of results) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
    const awards = await platform.readAwards(accountId, "2027-01");
    expect(awards.reduce((sum, award) => sum + award.xp, 0)).toBe(xp);
    expect(awards.map(({ source }) => source)).toEqual(
      expect.arrayContaining(["session", "tournament_place"]),
    );
  }
  expect(results[0]?.accountId).toBe(first);
  // What was provisional gets its difference with the level of January.
  await platform.untilDelivered();
  const [past] = await platform.readPast(second);
  const difference = Math.floor((100 * (past?.nextMultiplier ?? 0)) / 1000) - 100;
  expect(difference).toBeGreaterThan(0);
  await vi.waitFor(async () =>
    expect(await platform.readLedger(second)).toContainEqual(
      expect.objectContaining({ kind: "loyalty_season_topup", amount: difference }),
    ),
  );
  expect((await platform.readRanking(first, "2027-01")).season.state).toBe("final");
});

import { randomUUIDv7 } from "node:crypto";

import { createBooksCheck } from "@knit-arcade/api/wallet";
import { sql } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  describeEntry,
  describePayout,
  describePrize,
  describeStake,
  describeStitches,
  startWallet,
  type TestWallet,
} from "./fixture.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

let platform: TestWallet;
let check: ReturnType<typeof createBooksCheck>;
beforeEach(async () => {
  platform = await startWallet();
  check = createCheck();
});
afterEach(async () => {
  await check.stop();
  await platform[Symbol.asyncDispose]();
});

const createCheck = (database = platform.database) =>
  createBooksCheck({
    database,
    clock: platform.clock,
    logger: platform.logger,
    reportError: platform.reportError,
  });

async function readReports() {
  const { rows } = await sql`
    select day::text, checked_balances, difference_count, differences
    from platform.ledger_check order by day`.execute(platform.database);
  return rows;
}

/** Changes a balance past the module, by one bead or stitch. */
const falsify = (accountId: string, currency: "beads" | "stitches") =>
  sql`
    update platform.wallet set ${sql.ref(currency)} = ${sql.ref(currency)} + 1
    where account_id = ${accountId}`.execute(platform.database);

const logLines = () =>
  platform
    .logs()
    .split("\n")
    .filter((line) => line !== "")
    .map((line): Record<string, unknown> => JSON.parse(line));

// [test:wallet/fr-018#1]
describe("The daily check of the books", () => {
  it("reports how many balances are right, and the value in circulation", async () => {
    const players = [await platform.createPlayer(), await platform.createPlayer()];
    const tournament = randomUUIDv7();
    for (const player of players) {
      await platform.post(describeStake(player, 100));
      await platform.post(describeStitches(player, 30));
      await platform.post(describeEntry(player, tournament, 50));
    }
    await platform.post(describePrize(players[0] ?? "", tournament, 60));
    await check.runIfDue();
    // Two currencies of two players, and one escrow.
    expect(await readReports()).toEqual([
      { day: "2027-01-04", checked_balances: 5, difference_count: 0, differences: [] },
    ]);
    expect(platform.reports).toEqual([]);
    expect(logLines().find(({ msg }) => msg === "the books were checked")).toMatchObject({
      circulation: { beads: 1800, stitches: 60 },
    });
  });

  it("finds a balance that is wrong by 1, raises an alarm and changes nothing", async () => {
    const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
    await platform.post(describeStitches(other, 5));
    await falsify(player, "beads");
    await falsify(other, "stitches");
    const read = async () => [
      await platform.balances(player),
      await platform.balances(other),
      await platform.readLedger(player),
      await platform.readLedger(other),
    ];
    const before = await read();
    await check.runIfDue();
    expect(await read()).toEqual(before);
    const differences = [
      { side: "player", id: player, currency: "beads", expected: 1000, found: 1001 },
      { side: "player", id: other, currency: "stitches", expected: 5, found: 6 },
    ];
    expect(await readReports()).toEqual([
      { day: "2027-01-04", checked_balances: 4, difference_count: 2, differences },
    ]);
    // One report for the error tracking, and a line of the log for each difference.
    expect(platform.reports).toEqual([{ id: player, error: expect.any(Error) }]);
    const alarms = logLines().filter(({ msg }) => msg === "a balance differs from its history");
    expect(alarms).toHaveLength(2);
    expect(alarms[1]).toMatchObject({ id: other, currency: "stitches", amount: 1, level: 50 });
  });

  it("finds an escrow that differs, and a ledger that does not add up to 0", async () => {
    const player = await platform.createPlayer();
    const tournament = randomUUIDv7();
    await platform.post(describeEntry(player, tournament, 50));
    await sql`delete from platform.ledger_escrow`.execute(platform.database);
    await platform.database.transaction().execute(async (tx) => {
      // Only an operator with all rights can do this.
      await sql`alter table platform.ledger_posting disable trigger user`.execute(tx);
      await sql`
        update platform.ledger_posting set amount = -999
        where side = 'issuance'`.execute(tx);
    });
    await check.runIfDue();
    expect(await readReports()).toMatchObject([
      {
        difference_count: 2,
        differences: [
          { side: "all", id: null, currency: "beads", expected: 0, found: 1 },
          { side: "escrow", id: tournament, currency: "beads", expected: 50, found: 0 },
        ],
      },
    ]);
  });

  it("raises no alarm because of transactions that arrive meanwhile", async () => {
    const players = await Promise.all(Array.from({ length: 4 }, () => platform.createPlayer()));
    const end = new AbortController();
    let count = 0;
    const playing = players.map(async (player) => {
      while (!end.signal.aborted) {
        await platform.post(describePayout(player, 7));
        await platform.post(describeStake(player, 3));
        count += 2;
      }
    });
    for (let day = 0; day < 20; day += 1) {
      await check.runIfDue();
      platform.clock.moveBy(DAY_MS);
    }
    end.abort();
    await Promise.all(playing);
    expect(count).toBeGreaterThan(20);
    const reports = await readReports();
    expect(reports).toHaveLength(20);
    for (const report of reports) {
      expect(report).toMatchObject({ checked_balances: 8, difference_count: 0 });
    }
    expect(platform.reports).toEqual([]);
  });

  it("runs from 03:00 UTC on, once a day, and keeps its reports for 400 days", async () => {
    await platform.createPlayer();
    platform.clock.moveTo(new Date("2027-02-01T02:59:59.999Z"));
    await check.runIfDue();
    expect(await readReports()).toEqual([]);
    platform.clock.moveBy(1);
    await check.runIfDue();
    platform.clock.moveBy(DAY_MS / 2);
    await check.runIfDue();
    expect(await readReports()).toHaveLength(1);
    platform.clock.moveTo(new Date("2028-03-07T03:00:00.000Z"));
    await check.runIfDue();
    const days = async () => (await readReports()).map((report) => Object(report).day);
    expect(await days()).toEqual(["2027-02-01", "2028-03-07"]);
    platform.clock.moveBy(DAY_MS);
    await check.runIfDue();
    expect(await days()).toEqual(["2028-03-07", "2028-03-08"]);
  });

  it("runs by itself after a start, and stops with the process", async () => {
    await platform.createPlayer();
    check.start();
    await expect.poll(readReports).toHaveLength(1);
    await check.stop();
  });

  it("raises one alarm if it is still missing at 04:00 UTC", async () => {
    // Nobody listens there.
    const broken = createCheck(platform.connect("postgres://nobody@127.0.0.1:1/none"));
    platform.clock.moveTo(new Date("2027-02-01T03:59:00.000Z"));
    await broken.runIfDue();
    expect(platform.reports).toEqual([]);
    platform.clock.moveBy(60_000);
    await broken.runIfDue();
    await broken.runIfDue();
    expect(platform.reports).toEqual([{ id: "2027-02-01", error: expect.any(Error) }]);
  });
});

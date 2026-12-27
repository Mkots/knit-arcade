import { ensureSeasons, runningSeason, seasonState } from "@knit-arcade/api/seasons";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startSeasons } from "./season-fixture.ts";

let seasons: Awaited<ReturnType<typeof startSeasons>>;

beforeAll(async () => {
  seasons = await startSeasons("season-start");
});
afterAll(() => seasons[Symbol.asyncDispose]());

const readSeasons = () =>
  seasons.database
    .selectFrom("platform.season")
    .select(["id", "starts_at", "ends_at", "finalized_at"])
    .orderBy("id")
    .execute();

const addResult = (seasonId: string) =>
  seasons.database
    .insertInto("platform.season_result")
    .values({
      season_id: seasonId,
      account_id: "0b1f6c1e-6c0c-4a37-9a50-6f0d9a4c2f10",
      level: 2,
      xp: 100,
      place: 9,
    })
    .execute();

describe("The start of a season", () => {
  // The scenario is that of FR-003. Its tag follows with the closing.
  it("happens while the backend is stopped from 30 January to 2 February", async () => {
    await seasons.startAt("2027-01-30T12:00:00.000Z");
    expect((await readSeasons()).map(({ id }) => id)).toEqual(["2027-01", "2027-02"]);
    const january = await readSeasons();

    await seasons.restartAt("2027-02-02T09:00:00.000Z");
    const [states, running] = await seasons.inTransaction(async (tx) => {
      const ids = ["2027-01", "2027-02", "2027-03", "2027-04"];
      const found = [];
      // oxlint-disable-next-line no-await-in-loop -- one connection runs them one after the other
      for (const id of ids) found.push(await seasonState(tx, id, seasons.clock()));
      return [found, await runningSeason(tx, seasons.clock())] as const;
    });
    expect(states).toEqual(["closing", "running", "upcoming", undefined]);
    expect(running).toMatchObject({ id: "2027-02", endsAt: new Date("2027-03-01T00:00:00.000Z") });
    expect((await readSeasons()).slice(0, 2)).toEqual(january);
  });

  it("makes up for several months, and changes nothing that exists", async () => {
    await seasons.startAt("2027-01-20T00:00:00.000Z");
    await seasons.finalize("2027-01");
    // As a definition does it.
    await seasons.database
      .insertInto("platform.season")
      .values({
        id: "2027-08",
        starts_at: new Date("2027-08-01T00:00:00.000Z"),
        ends_at: new Date("2027-09-01T00:00:00.000Z"),
      })
      .execute();
    await seasons.restartAt("2027-05-03T00:00:00.000Z");
    const rows = await readSeasons();
    expect(rows.map(({ id }) => id)).toEqual([
      "2027-01",
      "2027-02",
      "2027-03",
      "2027-04",
      "2027-05",
      "2027-06",
      "2027-08",
    ]);
    expect(rows[0]?.finalized_at).not.toBeNull();

    await Promise.all(
      Array.from({ length: 5 }, () => ensureSeasons(seasons.database, seasons.clock())),
    );
    expect(await readSeasons()).toEqual(rows);
  });
});

describe("The results of a season", () => {
  // The scenario is that of FR-010. Its tag follows with the closing.
  it("are neither changed nor added after the finalization", async () => {
    await seasons.startAt("2027-01-20T00:00:00.000Z");
    await seasons.finalize("2027-01", [{ level: 21, xp: 13_600 }]);
    await expect(addResult("2027-01")).rejects.toThrow("are final");
    await expect(addResult("2027-02")).resolves.toBeDefined();
    const change = seasons.database.updateTable("platform.season_result").set({ xp: 1 });
    await expect(change.where("season_id", "=", "2027-01").execute()).rejects.toThrow("are final");
    const removal = await seasons.database
      .deleteFrom("platform.season_result")
      .where("season_id", "=", "2027-01")
      .executeTakeFirst();
    expect(removal.numDeletedRows).toBe(1n);
  });
});

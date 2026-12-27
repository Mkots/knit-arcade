import {
  createSeasonKind,
  definitionOf,
  levelTrackInUse,
  runningSeason,
} from "@knit-arcade/api/seasons";
import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  createCaller,
  createProofs,
  newId,
  readError,
  startPlatform,
} from "./platform-stand-ins.ts";
import { startSeasons } from "./season-fixture.ts";

const [knownTrack, otherTrack] = [newId(), newId()];
const frost = { seasonId: "2027-02", name: { en: "Frost and Fibre" }, theme: "winter" };

let seasons: Awaited<ReturnType<typeof startSeasons>>;
let platform: Awaited<ReturnType<typeof startPlatform>>;
let caller: ReturnType<typeof createCaller>;

beforeAll(async () => {
  seasons = await startSeasons("season-definition");
  const { clock, databaseUrl } = seasons;
  const proofs = createProofs(clock);
  const levelTracks = {
    exists: (_: unknown, trackId: string) =>
      Promise.resolve([knownTrack, otherTrack].includes(trackId)),
  };
  const kinds = [createSeasonKind({ clock, levelTracks })];
  platform = await startPlatform({ databaseUrl, kinds, proofs, clock });
  caller = createCaller(platform.url, proofs);
});
afterAll(async () => {
  await platform[Symbol.asyncDispose]();
  await seasons[Symbol.asyncDispose]();
});
beforeEach(async () => {
  await seasons.startAt("2027-01-20T00:00:00.000Z");
  await sql`truncate platform.definition`.execute(seasons.database);
});

/** Publishes, and returns the reasons of a refusal as pairs of field and code. */
async function publish(id: string, version: number, document: object): Promise<unknown[]> {
  const { status, body } = await caller.publish("season", id, version, document);
  if (status === 200) return [];
  expect(status).toBe(422);
  const { details } = readError(body);
  const reasons = details?.["reasons"];
  if (!Array.isArray(reasons)) throw new Error("The refusal has no reasons");
  return reasons.map((reason: { field: string; code: string }) => [reason.field, reason.code]);
}

const read = (seasonId: string) => seasons.inTransaction((tx) => definitionOf(tx, seasonId));
const defaults = { name: null, description: null, theme: "classic", levelTrackId: null };
const inForce = { name: frost.name, description: null, theme: "winter", levelTrackId: null };

describe("Definitions of seasons", () => {
  // [test:seasons/fr-015-second#1]
  it("refuse a second one for 2027-02, also at the same instant", async () => {
    const ids = [newId(), newId()] as const;
    const documents = [frost, { ...frost, name: { en: "Warm Wool" }, theme: "spring" }] as const;
    const answers = await Promise.all([
      publish(ids[0], 1, documents[0]),
      publish(ids[1], 1, documents[1]),
    ]);
    const winner = answers.findIndex((reasons) => reasons.length === 0);
    expect(answers[1 - winner]).toEqual([["seasonId", "not_unique"]]);
    expect(await read("2027-02")).toEqual(
      winner === 0 ? inForce : { ...inForce, ...pick(documents[1]) },
    );

    // The document that is in force can still change.
    expect(await publish(ids[winner] ?? "", 2, { ...frost, theme: "classic" })).toEqual([]);
    expect(await read("2027-02")).toEqual({ ...inForce, theme: "classic" });
  });

  it("name every broken rule at once, and change nothing", async () => {
    const [first, second] = [newId(), newId()];
    expect(await publish(first, 1, frost)).toEqual([]);
    expect(await publish(second, 1, { ...frost, seasonId: "2027-03" })).toEqual([]);
    const moved = { ...frost, seasonId: "2027-03", levelTrackId: newId() };
    expect(await publish(first, 2, moved)).toEqual([
      ["seasonId", "not_unique"],
      ["seasonId", "not_changeable"],
      ["levelTrackId", "unknown_reference"],
    ]);
    expect(await publish(first, 2, { ...frost, name: { en: "No" }, multiplier: 9 })).toEqual([
      ["name.en", "too_short"],
      ["multiplier", "unknown_field"],
    ]);
    expect(await read("2027-02")).toEqual(inForce);
    expect(await read("2027-03")).toEqual(inForce);
  });

  it("cannot be withdrawn", async () => {
    const id = newId();
    expect(await publish(id, 1, frost)).toEqual([]);
    const { status, body } = await caller.publish("season", id, 2, null);
    expect([status, readError(body).details]).toMatchObject([
      422,
      { reasons: [{ field: "", code: "withdrawal_not_possible" }] },
    ]);
    expect(await read("2027-02")).toEqual(inForce);
  });

  it("are accepted for a season far ahead, and refused for one before the platform existed", async () => {
    expect(await publish(newId(), 1, { ...frost, seasonId: "2028-01" })).toEqual([]);
    expect(await read("2028-01")).toEqual(inForce);
    expect(await publish(newId(), 1, { ...frost, seasonId: "2026-12" })).toEqual([
      ["seasonId", "season_finalized"],
    ]);
  });
});

describe("Changes of a definition", () => {
  // [test:seasons/fr-016#1]
  it("can give a running season another name and theme until it is finalized", async () => {
    const id = newId();
    const withTrack = { ...frost, levelTrackId: knownTrack };
    expect(await publish(id, 1, withTrack)).toEqual([]);

    await seasons.restartAt("2027-02-10T00:00:00.000Z");
    const changed = {
      ...withTrack,
      name: { en: "Thaw" },
      description: { en: "It drips." },
      theme: "spring",
    };
    expect(await publish(id, 2, changed)).toEqual([]);
    const running = await seasons.inTransaction((tx) => runningSeason(tx, seasons.clock()));
    expect(running).toMatchObject({
      id: "2027-02",
      name: { en: "Thaw" },
      description: { en: "It drips." },
      theme: "spring",
      levelTrackId: knownTrack,
    });

    await seasons.restartAt("2027-03-01T00:05:00.000Z");
    expect(await publish(id, 3, { ...changed, theme: "summer" })).toEqual([]);
    await seasons.finalize("2027-02");
    expect(await publish(id, 4, withTrack)).toEqual([["seasonId", "season_finalized"]]);
    expect(await read("2027-02")).toMatchObject({ name: { en: "Thaw" }, theme: "summer" });
  });

  // [test:seasons/fr-016-minute#1]
  it("cannot replace the level track 59 seconds before the start, and can 60 seconds before it", async () => {
    const id = newId();
    const inUse = (trackId: string) =>
      seasons.inTransaction((tx) => levelTrackInUse(tx, trackId, seasons.clock()));
    expect(await publish(id, 1, { ...frost, levelTrackId: knownTrack })).toEqual([]);
    seasons.clock.moveTo(new Date("2027-01-31T23:59:00.000Z"));
    expect(await publish(id, 2, { ...frost, levelTrackId: otherTrack })).toEqual([]);
    expect(await inUse(otherTrack)).toBe(false);

    seasons.clock.moveTo(new Date("2027-01-31T23:59:01.000Z"));
    const fixed = [["levelTrackId", "level_track_fixed"]];
    expect(await publish(id, 3, { ...frost, levelTrackId: knownTrack })).toEqual(fixed);
    expect(await publish(id, 3, frost)).toEqual(fixed);
    expect(await read("2027-02")).toMatchObject({ levelTrackId: otherTrack });
    expect([await inUse(otherTrack), await inUse(knownTrack)]).toEqual([true, false]);

    // Every track stays in force until nothing can use it any more.
    await seasons.restartAt("2027-03-01T00:05:00.000Z");
    expect(await inUse(otherTrack)).toBe(true);
    await seasons.finalize("2027-02");
    expect(await inUse(otherTrack)).toBe(false);
  });

  // [test:seasons/fr-016-late#1]
  it("give a running season its first definition only without a level track", async () => {
    await seasons.restartAt("2027-02-10T00:00:00.000Z");
    const id = newId();
    expect(await publish(id, 1, { ...frost, levelTrackId: knownTrack })).toEqual([
      ["levelTrackId", "level_track_fixed"],
    ]);
    expect(await read("2027-02")).toEqual(defaults);
    expect(await publish(id, 1, frost)).toEqual([]);
    expect(await read("2027-02")).toEqual(inForce);
  });
});

function pick({ name, theme }: Pick<typeof frost, "name" | "theme">) {
  return { name, theme };
}

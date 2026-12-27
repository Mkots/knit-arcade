import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, expect, it } from "vitest";

import { defaultItem, startProgression, type TestProgression } from "./progression-setup.ts";

const STARTER_ITEM = "00000000-0000-7000-8015-000000000001";
const LEVELS = Array.from({ length: 12 }, (_, index) => 5 * (index + 1));

let platform: TestProgression;
beforeAll(async () => {
  platform = await startProgression();
});
afterAll(() => platform[Symbol.asyncDispose]());

type Change = Readonly<Record<number, { readonly level?: number; readonly itemId?: string }>>;

/** The items of the default track from the last to the first, with changes of single entries by their position. */
const describeTrack = (change: Change = {}) => ({
  title: "Winter 2027",
  items: LEVELS.map((level, index) =>
    Object.assign({ level, itemId: defaultItem(65 - level) }, change[index]),
  ),
});

const publishTrack = async (
  document: Parameters<TestProgression["publish"]>[3] = describeTrack(),
  { id = randomUUID(), version = 1 } = {},
) => ({ id, result: await platform.publish("level-track", id, version, document) });

const reachLevel5 = async () => {
  const player = await platform.createPlayer();
  const { levels } = await platform.award(player, "session", { baseXp: 1100 });
  return levels.at(-1)?.itemId;
};

// [test:progression/fr-015#1]
it("A track with 12 items is accepted, and one with 11, a repeated or a starter item is refused with the reason", async () => {
  const { id, result } = await publishTrack();
  expect(result).toEqual(["accepted"]);
  // Until a season uses it, it can change.
  expect((await publishTrack(describeTrack(), { id, version: 2 })).result).toEqual(["accepted"]);

  const track = describeTrack();
  const refused: [Parameters<typeof publishTrack>[0], string[]][] = [
    [{ ...track, items: track.items.slice(0, 11) }, ["items level_missing"]],
    [describeTrack({ 1: { itemId: defaultItem(60) } }), ["items.1.itemId item_repeated"]],
    [describeTrack({ 3: { itemId: STARTER_ITEM } }), ["items.3.itemId item_starter"]],
    [describeTrack({ 3: { itemId: randomUUID() } }), ["items.3.itemId unknown_reference"]],
    [
      describeTrack({ 2: { level: 5 }, 3: { itemId: STARTER_ITEM } }),
      ["items level_missing", "items.2.level level_repeated", "items.3.itemId item_starter"],
    ],
    [describeTrack({ 0: { level: 6 } }), ["items.0.level not_in_list"]],
    [{ ...track, beads: 100 }, ["beads unknown_field"]],
    [{ ...track, title: "" }, ["title too_short"]],
    [null, [" withdrawal_not_possible"]],
  ];
  for (const [document, reasons] of refused) {
    // oxlint-disable-next-line no-await-in-loop
    expect((await publishTrack(document)).result).toEqual(reasons);
  }
});

// [test:progression/fr-016#1]
it("A season without a track of its own grants the items of the default track", async () => {
  expect(await reachLevel5()).toBe(defaultItem(5));
  expect(await platform.publishSeason("2027-02", null)).toEqual(["accepted"]);
  const { id } = await publishTrack();
  expect(await platform.publishSeason("2027-03", id)).toEqual(["accepted"]);
  expect(await platform.publishSeason("2027-04", randomUUID())).toEqual([
    "levelTrackId unknown_reference",
  ]);
  await platform.moveTo("2027-02-10T12:00:00.000Z");
  expect(await reachLevel5()).toBe(defaultItem(5));
  await platform.moveTo("2027-03-10T12:00:00.000Z");
  expect(await reachLevel5()).toBe(defaultItem(60));
});

// [test:progression/fr-016-started#1]
it("A track is changed after its season began", async () => {
  const { id } = await publishTrack();
  expect(await platform.publishSeason("2027-05", id)).toEqual(["accepted"]);
  const other = describeTrack({ 0: { itemId: defaultItem(5) }, 11: { itemId: defaultItem(60) } });
  await platform.moveTo("2027-04-30T23:58:59.999Z");
  expect((await publishTrack(describeTrack(), { id, version: 2 })).result).toEqual(["accepted"]);
  for (const instant of ["2027-04-30T23:59:00.001Z", "2027-05-10T12:00:00.000Z"]) {
    // oxlint-disable-next-line no-await-in-loop
    await platform.moveTo(instant);
    // oxlint-disable-next-line no-await-in-loop
    expect((await publishTrack(other, { id, version: 3 })).result).toEqual([" track_in_use"]);
  }
  expect(await reachLevel5()).toBe(defaultItem(60));
});

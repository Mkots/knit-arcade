import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { startLoyalty, type TestLoyalty } from "./loyalty-fixture.ts";

let platform: TestLoyalty;
beforeAll(async () => {
  platform = await startLoyalty();
});
afterAll(() => platform[Symbol.asyncDispose]());
beforeEach(() => platform.startAt("2027-01-15T12:00:00.000Z"));

async function play(player: string) {
  const { id, server } = await platform.begin(player);
  await server.result();
  return (await platform.readSession(player, id)).effects?.loyalty;
}

const readDays = async (player: string): Promise<string[]> =>
  (await platform.selectGrants(player).execute())
    .filter(({ cause }) => cause === "active_day")
    .map(({ cause_id: day }) => day);

// [test:loyalty/fr-005#1]
describe("An active day", () => {
  it("is worth 50 stitches with the first settled session, and nothing with the second one", async () => {
    const player = await platform.createPlayer();
    expect(await play(player)).toMatchObject({ stitches: 50, activeDayStitches: 50 });
    expect(await play(player)).toMatchObject({ stitches: 50, activeDayStitches: 0 });
    platform.clock.moveTo(new Date("2027-01-16T00:00:00.000Z"));
    expect(await play(player)).toMatchObject({ activeDayStitches: 50 });
    expect(await readDays(player)).toEqual(["2027-01-15", "2027-01-16"]);
    expect((await platform.balances(player)).stitches).toBe(250);
  });

  it("is the one of the charge, and leaves the day of the settlement open", async () => {
    const player = await platform.createPlayer();
    platform.clock.moveTo(new Date("2027-01-15T23:59:00.000Z"));
    const { server } = await platform.begin(player);
    platform.clock.moveTo(new Date("2027-01-16T00:10:00.000Z"));
    await server.result();
    expect(await readDays(player)).toEqual(["2027-01-15"]);
    expect(await play(player)).toMatchObject({ activeDayStitches: 50 });
    expect(await readDays(player)).toEqual(["2027-01-15", "2027-01-16"]);
  });
});

// [test:loyalty/fr-005-refund#1]
it("belongs to the second session if the first one of the day is refunded", async () => {
  const player = await platform.createPlayer();
  const { server } = await platform.begin(player);
  await server.failure();
  expect(await readDays(player)).toEqual([]);
  const second = await platform.begin(player);
  await second.server.result();
  const [, activeDay] = await platform.selectGrants(player).execute();
  expect(activeDay).toMatchObject({ cause: "active_day", amount: 50, reference_id: second.id });
  expect(await readDays(player)).toHaveLength(1);
});

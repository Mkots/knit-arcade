import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

import { startClosing, type TestClosing } from "./season-fixture.ts";

let seasons: TestClosing;

beforeAll(async () => {
  seasons = await startClosing("season-alarm");
});
afterAll(() => seasons[Symbol.asyncDispose]());
beforeEach(() => seasons.startAt("2027-01-20T00:00:00.000Z"));

const readAlarms = () =>
  seasons
    .logs()
    .filter(({ msg }) => msg === "season close overdue")
    .map(({ season, waitedMs, waitingFor }) => ({ season, waitedMs, waitingFor }));

const MINUTE = 60_000;
const passTime = async (minutes: number): Promise<void> => {
  for (let passed = 0; passed < 2 * minutes; passed += 1) {
    seasons.clock.moveBy(MINUTE / 2);
    await seasons.closing.close();
  }
};

// [test:seasons/fr-014#1]
it("A consequence of January that fails for 61 minutes raises one alarm, and then one each hour", async () => {
  await seasons.addPlayer({ xp: 100 });
  seasons.open.add("events");
  seasons.clock.moveTo(new Date("2027-02-01T00:00:00.000Z"));
  await passTime(59);
  expect(readAlarms()).toEqual([]);
  await passTime(2);
  const first = { season: "2027-01", waitedMs: 60 * MINUTE, waitingFor: "events" };
  expect(readAlarms()).toEqual([first]);
  expect(seasons.reports).toEqual([
    {
      message: "Error: The season 2027-01 waits for events since 60 minutes",
      id: "season-2027-01",
    },
  ]);
  expect((await seasons.readSeason("2027-01")).finalizedAt).toBeNull();

  // Another process knows about the alarm.
  await seasons.createOther().close();
  expect(readAlarms()).toHaveLength(1);
  await passTime(60);
  expect(readAlarms()).toEqual([first, { ...first, waitedMs: 120 * MINUTE }]);

  seasons.open.clear();
  await passTime(61);
  expect((await seasons.readSeason("2027-01")).finalizedAt).not.toBeNull();
  expect(readAlarms()).toHaveLength(2);
});

it("A closing that fails itself is named as well, with its reason", async () => {
  seasons.clock.moveTo(new Date("2027-02-01T01:00:00.000Z"));
  const closing = seasons.createClosing({
    standings: { page: () => Promise.reject(new Error("The standings are broken")) },
  });
  await closing.close();
  expect(readAlarms()).toEqual([
    { season: "2027-01", waitedMs: 60 * MINUTE, waitingFor: "closing" },
  ]);
  expect(JSON.stringify(seasons.logs())).toContain("The standings are broken");
});

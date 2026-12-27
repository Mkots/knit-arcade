import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startRewards, type TestRewards } from "./setup.ts";

let platform: TestRewards;
beforeAll(async () => {
  platform = await startRewards();
});
afterAll(() => platform[Symbol.asyncDispose]());

const readStitches = async (player: string): Promise<number> =>
  (await platform.balances(player)).stitches;

// [test:daily-rewards/fr-001#1]
describe("The calendar", () => {
  it.each([
    ["2027-02", 28],
    ["2028-02", 29],
    ["2027-04", 30],
    ["2027-01", 31],
  ])("of %s has one reward for each of its %i days", async (month, length) => {
    const player = await platform.registerAt(`${month}-01T00:00:00.000Z`);
    platform.moveTo(`${month}-${length}T23:59:59.999Z`);
    const calendar = await platform.readCalendar(player);
    expect(calendar.month).toBe(month);
    expect(calendar.days.map(({ day }) => day)).toEqual(
      Array.from({ length }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`),
    );
    expect(calendar.days.every(({ reward }) => reward.stitches > 0)).toBe(true);
    expect(calendar.dayEndsAt).toBe(calendar.monthEndsAt);
  });

  it("belongs to the current month, and names each state, price and end", async () => {
    const player = await platform.registerAt("2027-01-05T23:00:00.000Z", 400);
    await platform.receive("claim", player, "2027-01-05");
    platform.moveTo("2027-01-10T09:30:00.000Z");
    const { days, ...calendar } = await platform.readCalendar(player);
    expect(calendar).toEqual({
      now: "2027-01-10T09:30:00.000Z",
      month: "2027-01",
      today: "2027-01-10",
      dayEndsAt: "2027-01-11T00:00:00.000Z",
      monthEndsAt: "2027-02-01T00:00:00.000Z",
      stitchBalance: 460,
      theme: null,
    });
    expect(days.map(({ state }) => state)).toEqual([
      ...Array(4).fill("before_registration"),
      "claimed",
      ...Array(4).fill("missed"),
      "available",
      ...Array(21).fill("upcoming"),
    ]);
    expect(days.flatMap(({ day, price }) => (price === null ? [] : [[day, price]]))).toEqual([
      ["2027-01-06", 128],
      ["2027-01-07", 336],
      ["2027-01-08", 144],
      ["2027-01-09", 152],
    ]);
    expect(days[6]).toEqual({
      day: "2027-01-07",
      reward: { stitches: 68, booster: "xp" },
      state: "missed",
      price: 336,
      text: null,
      picture: null,
    });

    platform.moveTo("2027-02-01T00:00:00.000Z");
    const next = await platform.readCalendar(player);
    expect(next.month).toBe("2027-02");
    expect(next.days.map(({ state }) => state)).toEqual([
      "available",
      ...Array(27).fill("upcoming"),
    ]);
  });
});

// [test:daily-rewards/fr-001-missing-day#1]
it("refuses a day that does not exist", async () => {
  const player = await platform.registerAt("2027-02-28T10:00:00.000Z");
  for (const day of ["2027-02-29", "2027-02-30", "2027-2-28", "today"]) {
    expect(await platform.receive("claim", player, day)).toMatchObject({
      status: 400,
      code: "invalid_request",
    });
  }
  expect(await platform.countGrants(player)).toBe(0);
  expect((await platform.readCalendar(player)).days).toHaveLength(28);
});

// [test:daily-rewards/fr-003#1]
describe("A claim", () => {
  it("gives the stitches of today", async () => {
    const player = await platform.registerAt("2027-01-05T10:00:00.000Z");
    expect(await platform.receive("claim", player, "2027-01-05")).toEqual({
      status: 201,
      isRepetition: false,
      received: {
        day: "2027-01-05",
        way: "claimed",
        price: null,
        reward: { stitches: 60, booster: null },
      },
    });
    expect(await platform.readRewards(player)).toEqual([["reward_bundle", 60]]);
    expect(await platform.readDay(player, 5)).toMatchObject({ state: "claimed", price: null });
  });

  it("gives a booster that ends 24 hours later on the 7th", async () => {
    const player = await platform.registerAt("2027-01-07T10:00:00.000Z");
    const { received } = await platform.receive("claim", player, "2027-01-07");
    expect(received?.reward).toEqual({
      stitches: 68,
      booster: {
        kind: "xp",
        startsAt: "2027-01-07T10:00:00.000Z",
        endsAt: "2027-01-08T10:00:00.000Z",
      },
    });
    expect(await readStitches(player)).toBe(68);
    expect(await platform.readBoosters(player)).toHaveLength(1);
  });

  it("is refused for every other day, and for a guest", async () => {
    const player = await platform.registerAt("2027-01-05T10:00:00.000Z");
    platform.moveTo("2027-01-09T10:00:00.000Z");
    for (const day of ["2027-01-08", "2027-01-10", "2026-12-09", "2027-02-09"]) {
      expect(await platform.receive("claim", player, day), day).toMatchObject({
        status: 409,
        code: "day_not_available",
      });
    }
    expect(await platform.countGrants(player)).toBe(0);
    const path = "/v1/calendar/2027-01-09/claim";
    const guest = await platform.request("POST", path, { key: randomUUID() });
    expect(guest.status).toBe(401);
    expect((await platform.request("GET", "/v1/calendar")).status).toBe(401);
    expect((await platform.request("POST", path, { player })).status).toBe(400);
  });
});

// [test:daily-rewards/fr-003-blocked#1]
it("refuses both ways to a blocked player", async () => {
  const player = await platform.registerAt("2027-01-05T10:00:00.000Z", 1000);
  platform.moveTo("2027-01-06T10:00:00.000Z");
  await platform.block(player);
  const refusal = { status: 403, code: "account_blocked" };
  expect(await platform.receive("claim", player, "2027-01-06")).toMatchObject(refusal);
  expect(await platform.receive("buy-back", player, "2027-01-05")).toMatchObject(refusal);
  expect(await readStitches(player)).toBe(1000);
  expect(await platform.countGrants(player)).toBe(0);
});

// [test:daily-rewards/fr-003-midnight#1]
it("refuses the 9th one millisecond after its end, and takes it before", async () => {
  const [late, early] = [
    await platform.registerAt("2027-01-08T10:00:00.000Z"),
    await platform.createPlayer(),
  ];
  platform.moveTo("2027-01-09T23:59:59.999Z");
  expect((await platform.receive("claim", early, "2027-01-09")).status).toBe(201);
  // The request waits for another operation of the player over midnight.
  const letGo = await platform.holdWallet(late);
  const other = platform.run(async (tx) => {
    await platform.accounts.lockAccount(tx, late);
    await platform.wallet.lockWallets(tx, [late]);
  });
  await platform.untilWaiting(1);
  const claiming = platform.receive("claim", late, "2027-01-09");
  await platform.untilWaiting(2);
  platform.moveTo("2027-01-10T00:00:00.000Z");
  await letGo();
  await other;
  expect(await claiming).toMatchObject({ status: 409, code: "day_not_available" });
  expect(await platform.countGrants(late)).toBe(0);
  expect(await platform.readDay(late, 9)).toMatchObject({ state: "missed", price: 152 });
});

// [test:daily-rewards/fr-004#1]
it("grants a day once to two tabs that claim it at the same time", async () => {
  const player = await platform.registerAt("2027-01-05T10:00:00.000Z");
  const letGo = await platform.holdWallet(player);
  const claiming = [1, 2].map(() => platform.receive("claim", player, "2027-01-05"));
  await platform.untilWaiting(2);
  await letGo();
  const answers = await Promise.all(claiming);
  expect(answers.map(({ status, code }) => code ?? String(status)).toSorted()).toEqual([
    "201",
    "already_received",
  ]);
  expect(await platform.readRewards(player)).toEqual([["reward_bundle", 60]]);
});

// [test:daily-rewards/fr-004-replay#1]
it("repeats the first answer to the same key, also after midnight", async () => {
  const player = await platform.registerAt("2027-01-07T10:00:00.000Z");
  const key = randomUUID();
  const first = await platform.receive("claim", player, "2027-01-07", key);
  platform.moveTo("2027-01-08T00:00:00.000Z");
  expect(await platform.receive("claim", player, "2027-01-07", key)).toEqual({
    ...first,
    status: 200,
    isRepetition: true,
  });
  expect(await platform.readRewards(player)).toEqual([["reward_bundle", 68]]);
  expect(await platform.readBoosters(player)).toHaveLength(1);

  const conflict = { status: 409, code: "idempotency_conflict" };
  expect(await platform.receive("claim", player, "2027-01-08", key)).toMatchObject(conflict);
  expect(await platform.receive("buy-back", player, "2027-01-07", key)).toMatchObject(conflict);
});

// [test:daily-rewards/sc-001#1]
it.each([
  ["2027-02", 28, 2744],
  ["2028-02", 29, 2900],
  ["2027-04", 30, 3060],
  ["2027-01", 31, 3224],
])("gives everything in %s to a player who claims all %i days", async (month, length, sum) => {
  const player = await platform.registerAt(`${month}-01T00:00:00.000Z`);
  for (const { day } of (await platform.readCalendar(player)).days) {
    platform.moveTo(`${day}T12:00:00.000Z`);
    expect((await platform.receive("claim", player, day)).status).toBe(201);
  }
  expect(await platform.readRewards(player)).toHaveLength(length);
  expect(await readStitches(player)).toBe(sum);
  const kinds = (await platform.readBoosters(player)).map((booster) => booster.split(" ")[0]);
  expect(kinds).toEqual(["xp", "loyalty", "xp", "loyalty"]);
});

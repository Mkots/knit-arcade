import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { findBreaches } from "../properties/invariants.ts";
import { startRewards, type TestRewards } from "./setup.ts";

const ATTEMPTS = 50;
const NOT_AVAILABLE = { status: 409, code: "day_not_available" };

let platform: TestRewards;
beforeAll(async () => {
  platform = await startRewards();
});
afterAll(() => platform[Symbol.asyncDispose]());

const readStitches = async (player: string): Promise<number> =>
  (await platform.balances(player)).stitches;

// [test:daily-rewards/fr-005#1]
it("buys back a missed day of this month, and no other day", async () => {
  const player = await platform.registerAt("2027-01-04T10:00:00.000Z", 1000);
  await platform.receive("claim", player, "2027-01-04");
  platform.moveTo("2027-01-10T10:00:00.000Z");
  for (const day of ["2027-01-10", "2027-01-11", "2027-01-03", "2026-12-10", "2027-02-05"]) {
    expect(await platform.receive("buy-back", player, day), day).toMatchObject(NOT_AVAILABLE);
  }
  expect(await platform.receive("buy-back", player, "2027-01-04")).toMatchObject({
    status: 409,
    code: "already_received",
  });
  expect(await readStitches(player)).toBe(1056);

  expect((await platform.receive("buy-back", player, "2027-01-05")).status).toBe(201);
  expect(await platform.readDay(player, 5)).toMatchObject({ state: "bought_back", price: null });
  expect(await platform.readDay(player, 6)).toMatchObject({ state: "missed", price: 128 });
  expect(await platform.receive("buy-back", player, "2027-01-05")).toMatchObject({
    code: "already_received",
  });
});

// [test:daily-rewards/fr-005-registration#1]
it("sells no day before the registration, also not on the last day of a month", async () => {
  const player = await platform.registerAt("2027-01-31T23:00:00.000Z", 1000);
  const { days } = await platform.readCalendar(player);
  expect(days.slice(0, 30).every(({ state }) => state === "before_registration")).toBe(true);
  expect(await platform.receive("buy-back", player, "2027-01-30")).toMatchObject(NOT_AVAILABLE);
  expect((await platform.receive("claim", player, "2027-01-31")).status).toBe(201);
  expect(await readStitches(player)).toBe(1164);
});

// [test:daily-rewards/fr-006#1]
it("sells the days of January until the month ends", async () => {
  const player = await platform.registerAt("2027-01-29T10:00:00.000Z", 1000);
  platform.moveTo("2027-01-31T23:59:59.999Z");
  expect((await platform.receive("buy-back", player, "2027-01-30")).status).toBe(201);
  const before = await platform.readLedger(player);
  platform.moveTo("2027-02-01T00:00:00.000Z");
  for (const day of ["2027-01-29", "2027-01-31"]) {
    expect(await platform.receive("buy-back", player, day)).toMatchObject(NOT_AVAILABLE);
  }
  expect(await platform.readLedger(player)).toEqual(before);
});

// [test:daily-rewards/fr-008#1]
it("debits the price and grants the reward together", async () => {
  const player = await platform.registerAt("2027-01-05T10:00:00.000Z", 200);
  platform.moveTo("2027-01-10T10:00:00.000Z");
  expect((await platform.receive("buy-back", player, "2027-01-05")).received).toEqual({
    day: "2027-01-05",
    way: "bought_back",
    price: 120,
    reward: { stitches: 60, booster: null },
  });
  expect(await platform.readRewards(player)).toEqual([
    ["calendar_buyback", -120],
    ["reward_bundle", 60],
  ]);
  expect(await readStitches(player)).toBe(140);
});

// [test:daily-rewards/fr-008-short#1]
it("never lets the reward pay for its own price", async () => {
  const [short, enough] = [
    await platform.registerAt("2027-01-07T10:00:00.000Z", 335),
    await platform.registerAt("2027-01-07T10:00:00.000Z", 336),
  ];
  platform.moveTo("2027-01-10T10:00:00.000Z");
  expect(await platform.receive("buy-back", short, "2027-01-07")).toMatchObject({
    status: 409,
    code: "insufficient_balance",
  });
  expect(await readStitches(short)).toBe(335);
  expect(await platform.readBoosters(short)).toEqual([]);
  expect(await platform.countGrants(short)).toBe(0);
  expect(await platform.readDay(short, 7)).toMatchObject({ state: "missed" });

  const { received } = await platform.receive("buy-back", enough, "2027-01-07");
  expect(received?.reward.booster).toEqual({
    kind: "xp",
    startsAt: "2027-01-10T10:00:00.000Z",
    endsAt: "2027-01-11T10:00:00.000Z",
  });
  expect(await readStitches(enough)).toBe(68);
});

// [test:daily-rewards/fr-008-race#1]
it("sells one of two days at the same time if the stitches cover only one", async () => {
  // 120 for the 5th and 128 for the 6th. The reward of the first one does not cover the second one.
  const player = await platform.registerAt("2027-01-05T10:00:00.000Z", 150);
  platform.moveTo("2027-01-10T10:00:00.000Z");
  const letGo = await platform.holdWallet(player);
  const buying = ["2027-01-05", "2027-01-06"].map((day) =>
    platform.receive("buy-back", player, day),
  );
  await platform.untilWaiting(2);
  await letGo();
  const answers = await Promise.all(buying);
  expect(answers.map(({ status, code }) => code ?? String(status)).toSorted()).toEqual([
    "201",
    "insufficient_balance",
  ]);
  const isFirst = answers[0]?.status === 201;
  expect(await readStitches(player)).toBe(isFirst ? 90 : 86);
  expect(await platform.countGrants(player)).toBe(1);
  expect((await platform.readLedger(player)).every(({ balance }) => balance >= 0)).toBe(true);
});

// [test:daily-rewards/sc-002#1]
describe(`${ATTEMPTS} attempts at the same time to receive a day`, () => {
  it.each([
    ["claim", "2027-01-10", [["reward_bundle", 80]]],
    [
      "buy-back",
      "2027-01-07",
      [
        ["calendar_buyback", -336],
        ["reward_bundle", 68],
      ],
    ],
  ] as const)("reward it once with %s", async (way, day, rewards) => {
    const player = await platform.registerAt("2027-01-05T10:00:00.000Z", 50_000);
    platform.moveTo("2027-01-10T10:00:00.000Z");
    const letGo = await platform.holdWallet(player);
    const receiving = Array.from({ length: ATTEMPTS }, () => platform.receive(way, player, day));
    // Those who have a connection wait for each other now.
    await platform.untilWaiting(2);
    await letGo();
    const answers = await Promise.all(receiving);
    expect(answers.filter(({ status }) => status === 201)).toHaveLength(1);
    expect(answers.filter(({ code }) => code === "already_received")).toHaveLength(ATTEMPTS - 1);
    expect(await platform.readRewards(player)).toEqual(rewards);
    expect(await platform.countGrants(player)).toBe(1);
    expect(await findBreaches(platform.database, [player])).toEqual([]);
  });
});

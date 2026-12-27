import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, expect, it } from "vitest";

import { startRewards, type TestRewards } from "./setup.ts";

let platform: TestRewards;
beforeAll(async () => {
  platform = await startRewards();
});
afterAll(() => platform[Symbol.asyncDispose]());

// [test:daily-rewards/fr-015#1]
it.each([
  ["xp", "loyalty"],
  ["loyalty", "xp"],
] as const)("counts a booster for %s from its start until before its end", async (kind, other) => {
  const player = await platform.registerAt("2027-01-05T12:00:00.000Z");
  await platform.grant(player, { boosters: [kind] });
  const answers = [];
  for (const instant of [
    "2027-01-05T11:59:59.999Z",
    "2027-01-05T12:00:00.000Z",
    "2027-01-06T11:59:59.999Z",
    "2027-01-06T12:00:00.000Z",
  ]) {
    answers.push(await platform.effective(player, kind, instant));
    expect(await platform.effective(player, other, instant)).toBe(1000);
    expect(await platform.effective(randomUUID(), kind, instant)).toBe(1000);
  }
  expect(answers).toEqual([1000, 1500, 1500, 1000]);
});

// [test:daily-rewards/fr-015-later#1]
it("keeps the answer for a charge when a booster is granted before the settlement", async () => {
  const player = await platform.registerAt("2027-01-05T12:00:00.000Z");
  const chargedAt = "2027-01-05T12:00:00.000Z";
  expect(await platform.effective(player, "loyalty", chargedAt)).toBe(1000);
  platform.clock.moveBy(1);
  await platform.grant(player, { boosters: ["loyalty"] });
  expect(await platform.effective(player, "loyalty", chargedAt)).toBe(1000);
  expect(await platform.effective(player, "loyalty", "2027-01-05T12:00:00.001Z")).toBe(1500);
});

it("shows the end of the last booster of each kind while it is active", async () => {
  const player = await platform.registerAt("2027-01-05T12:00:00.000Z");
  const none = { now: "2027-01-05T12:00:00.000Z", permille: 1500, xp: null, loyalty: null };
  expect(await platform.readActive(player)).toEqual(none);
  await platform.grant(player, { boosters: ["xp", "xp", "loyalty"] });
  expect(await platform.readActive(player)).toEqual({
    ...none,
    xp: { endsAt: "2027-01-07T12:00:00.000Z" },
    loyalty: { endsAt: "2027-01-06T12:00:00.000Z" },
  });
  platform.moveTo("2027-01-06T12:00:00.000Z");
  expect(await platform.readActive(player)).toMatchObject({
    xp: { endsAt: "2027-01-07T12:00:00.000Z" },
    loyalty: null,
  });
  const guest = await platform.request("GET", "/v1/boosters");
  expect(guest.status).toBe(401);
});

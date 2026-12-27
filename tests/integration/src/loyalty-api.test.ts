import { randomUUIDv7 } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { readCode } from "./identity/start-identity.ts";
import { startLoyalty, type TestLoyalty } from "./loyalty-fixture.ts";

let platform: TestLoyalty;
beforeAll(async () => {
  platform = await startLoyalty();
});
afterAll(() => platform[Symbol.asyncDispose]());
beforeEach(async () => {
  platform.setLevel(() => Promise.resolve(1));
  await platform.startAt("2027-01-15T12:00:00.000Z");
});

/** Settles sessions with a spend that rises by one, and returns the spends of all grants. */
async function settleMany(player: string, first: number, last: number): Promise<void> {
  for (let spend = first; spend <= last; spend += 1) await platform.settle(player, { spend });
}

// [test:loyalty/fr-014#1]
it("lists the grants with their calculation, the newest first and 20 at a time", async () => {
  const player = await platform.createPlayer();
  await settleMany(player, 1, 44);
  const pages = [await platform.readList(player)];
  for (let next = pages[0]?.nextAfter; next; next = pages.at(-1)?.nextAfter) {
    pages.push(await platform.readList(player, next));
  }
  expect(pages.map(({ grants }) => grants.length)).toEqual([20, 20, 5]);
  const grants = pages.flatMap((page) => page.grants);
  const spends = grants.filter(({ cause }) => cause === "session").map(({ base }) => base);
  expect(spends).toEqual(Array.from({ length: 44 }, (_, index) => 44 - index));
  expect(grants[0]).toEqual({
    id: expect.any(String),
    cause: "session",
    referenceId: expect.any(String),
    decidedAt: "2027-01-15T12:00:00.000Z",
    base: 44,
    multiplier: 1000,
    booster: 1000,
    amount: 44,
    provisional: false,
    correction: null,
  });
});

describe("The next page of the list", () => {
  // [test:loyalty/fr-014-paging#1]
  it("starts right after the last entry of the one before, also if something new arrived", async () => {
    const player = await platform.createPlayer();
    await settleMany(player, 1, 30);
    const first = await platform.readList(player);
    await settleMany(player, 31, 35);
    const second = await platform.readList(player, first.nextAfter ?? "");
    const spends = [...first.grants, ...second.grants]
      .filter(({ cause }) => cause === "session")
      .map(({ base }) => base);
    expect(spends).toEqual(Array.from({ length: 30 }, (_, index) => 30 - index));
    expect(second.nextAfter).toBeNull();
  });

  // [test:loyalty/fr-014-cursor#1]
  it.each(["1", "", "not-a-uuid", "0197f2a0-0000-7000-8000"])(
    "is refused for the cursor %j",
    async (after) => {
      const player = await platform.createPlayer();
      const answer = await platform.request("GET", `/v1/loyalty/grants?after=${after}`, { player });
      expect([answer.status, readCode(answer)]).toEqual([400, "invalid_request"]);
    },
  );
});

it("shows the multiplier with its reason, and the active day of today", async () => {
  const player = await platform.createPlayer();
  await platform.moveTo("2027-02-14T10:00:00.000Z");
  await platform.run((tx) =>
    platform.finalizeIn(tx, "2027-01", [{ accountId: player, level: 11 }]),
  );
  platform.setLevel(() => Promise.resolve(21));
  const expected = {
    now: "2027-02-14T10:00:00.000Z",
    multiplier: {
      seasonId: "2027-02",
      permille: 1100,
      final: true,
      basedOn: { seasonId: "2027-01", level: 11 },
    },
    activeDay: { day: "2027-02-14", granted: false },
    forecast: { status: "available", level: 21, permille: 1200, largest: false },
  };
  expect(await platform.readOverview(player)).toEqual(expected);
  await platform.settle(player);
  expect(await platform.readOverview(player)).toEqual({
    ...expected,
    activeDay: { day: "2027-02-14", granted: true },
  });
});

// [test:loyalty/fr-013-largest#1]
it.each([
  [50, 1490, false],
  [51, 1500, true],
  [60, 1500, true],
])(
  "forecasts from level %i the multiplier %i, and says whether it is the largest",
  async (level, permille, largest) => {
    const player = await platform.createPlayer();
    platform.setLevel(() => Promise.resolve(level));
    const { forecast } = await platform.readOverview(player);
    expect(forecast).toEqual({ status: "available", level, permille, largest });
  },
);

// [test:loyalty/fr-016-partial#1]
it("shows everything but the forecast while the level cannot be read", async () => {
  const player = await platform.createPlayer();
  await platform.settle(player);
  platform.setLevel(() => Promise.reject(new Error("The level is broken")));
  expect(await platform.readOverview(player)).toMatchObject({
    multiplier: { permille: 1000, final: true },
    activeDay: { granted: true },
    forecast: { status: "unavailable" },
  });
  expect((await platform.readList(player)).grants).toHaveLength(2);
});

// [test:loyalty/fr-017#1]
it("answers a player about themselves only, and a guest not at all", async () => {
  const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
  await settleMany(player, 1, 25);
  for (const path of ["/v1/loyalty", "/v1/loyalty/grants"]) {
    const answer = await platform.request("GET", path);
    expect([answer.status, readCode(answer)]).toEqual([401, "sign_in_required"]);
    expect(Object.keys(Object(answer.body))).toEqual(["error"]);
    const own = await platform.request("GET", path, { player });
    expect(own.headers.get("cache-control")).toBe("private, no-store");
  }
  // Neither a parameter nor the cursor of somebody else leads to their grants.
  const { nextAfter } = await platform.readList(player);
  expect(nextAfter).not.toBeNull();
  const foreign = await platform.request(
    "GET",
    `/v1/loyalty/grants?after=${nextAfter}&accountId=${player}`,
    { player: other },
  );
  expect(foreign.body).toEqual({ grants: [], nextAfter: null });
  expect((await platform.readList(other, randomUUIDv7())).grants).toEqual([]);
  const { activeDay } = await platform.readOverview(other);
  expect(activeDay.granted).toBe(false);
});

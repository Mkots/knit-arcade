import { randomUUID } from "node:crypto";

import type { AchievementDocument } from "@knit-arcade/contracts";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  describeAchievement,
  startAchievements,
  type TestAchievements,
} from "./achievements-fixtures.ts";
import { GAME_ID } from "./game-sessions/catalog.ts";

const SEASON = { kind: "season" } as const;

let platform: TestAchievements;
beforeAll(async () => {
  platform = await startAchievements();
});
beforeEach(async () => {
  await platform.clear();
  await platform.moveTo("2027-01-20T12:00:00.000Z");
});
afterAll(() => platform[Symbol.asyncDispose]());

/** The answer to a first version. */
const publish = (change: Partial<AchievementDocument>, id: string = randomUUID()) =>
  platform.publishVersion(id, 1, describeAchievement(change));

const window = (startsOn: string, endsOn: string) =>
  ({ kind: "window", startsOn, endsOn }) as const;

describe("The checks of a definition", () => {
  // [test:achievements/fr-010#1]
  it("The thresholds are 10, 10 and 20", async () => {
    expect(await publish({ thresholds: { bronze: 10, silver: 10, gold: 20 } })).toEqual([
      "thresholds.silver out_of_range",
    ]);
    expect(await publish({ thresholds: { bronze: 10, silver: 30, gold: 20 } })).toEqual([
      "thresholds.gold out_of_range",
    ]);
    expect(await publish({ thresholds: { bronze: 10, silver: 11, gold: 12 } })).toEqual([
      "accepted",
    ]);
    // Nothing of what was refused is there.
    expect(await platform.readList()).toHaveLength(1);
  });

  it.each<[string, Partial<AchievementDocument>, string[]]>([
    [
      "a performance above 1000",
      { metric: "best_performance", thresholds: { bronze: 1, silver: 1000, gold: 1001 } },
      ["thresholds.gold out_of_range"],
    ],
    [
      "a level above 60",
      { metric: "level_reached", thresholds: { bronze: 1, silver: 60, gold: 61 } },
      ["thresholds.gold out_of_range"],
    ],
    [
      "more games than the arcade offers",
      { metric: "distinct_games", thresholds: { bronze: 1, silver: 2, gold: 90 } },
      ["thresholds.gold out_of_range"],
    ],
    [
      "29 active days in a season",
      { metric: "active_days", period: SEASON, thresholds: { bronze: 1, silver: 28, gold: 29 } },
      ["thresholds.gold out_of_range"],
    ],
    [
      "more active days than the window has",
      {
        metric: "active_days",
        period: window("2027-01-21", "2027-01-24"),
        thresholds: { bronze: 1, silver: 3, gold: 4 },
      },
      ["thresholds.gold out_of_range"],
    ],
    ["an unknown game", { gameId: "no-such-game" }, ["gameId unknown_reference"]],
    [
      "limits that the metric does not allow",
      { metric: "active_days", gameId: GAME_ID, minimumPerformance: 5 },
      ["gameId not_allowed_for_metric", "minimumPerformance not_allowed_for_metric"],
    ],
    [
      "a window that starts today",
      { period: window("2027-01-20", "2027-01-24") },
      ["period.startsOn window_started"],
    ],
    [
      "a window of 32 days",
      { period: window("2027-02-01", "2027-03-05") },
      ["period.endsOn out_of_range"],
    ],
    [
      "a window without a day",
      { period: window("2027-02-01", "2027-02-01") },
      ["period.endsOn out_of_range"],
    ],
  ])("refuse %s", async (_name, change, reasons) => {
    expect(await publish(change)).toEqual(reasons);
  });

  it("name wrong fields and broken rules together", async () => {
    const answer = await publish({
      title: { en: "" },
      metric: "best_performance",
      thresholds: { bronze: 0, silver: 1001, gold: 100_001 },
    });
    const fields = ["title.en", "thresholds.bronze", "thresholds.silver", "thresholds.gold"];
    expect(new Set(answer.map((reason) => reason.split(" ")[0]))).toEqual(new Set(fields));
  });

  it("accept exactly the highest numbers", async () => {
    const accepted = [
      publish({ metric: "best_performance", thresholds: { bronze: 1, silver: 2, gold: 1000 } }),
      publish({ metric: "level_reached", thresholds: { bronze: 1, silver: 2, gold: 60 } }),
      publish({ thresholds: { bronze: 1, silver: 2, gold: 100_000 } }),
      publish({
        metric: "active_days",
        period: SEASON,
        thresholds: { bronze: 1, silver: 2, gold: 28 },
      }),
      publish({
        metric: "active_days",
        period: window("2027-01-21", "2027-02-21"),
        thresholds: { bronze: 1, silver: 2, gold: 31 },
      }),
    ];
    expect(await Promise.all(accepted)).toEqual(accepted.map(() => ["accepted"]));
  });
});

// [test:achievements/fr-008#1]
it("Counting starts with the first acceptance, and a new text does not start it again", async () => {
  const id = await platform.add();
  const player = await platform.createPlayer();
  await platform.settle(player);
  await platform.moveTo("2027-01-22T12:00:00.000Z");
  const next = describeAchievement({ title: { en: "Night Knitter" } });
  expect(await platform.publishVersion(id, 2, next)).toEqual(["accepted"]);
  await platform.settle(player, { chargedAt: "2027-01-21T12:00:00.000Z" });
  await platform.untilDelivered();
  // The same version again changes nothing either.
  await platform.publishVersion(id, 2, next);
  expect(await platform.readList(player)).toMatchObject([
    { title: "Night Knitter", countsFrom: "2027-01-20T12:00:00.000Z", value: 2 },
  ]);
});

// [test:achievements/fr-008-before#1]
it("A session charged one second before the acceptance is settled after it", async () => {
  await platform.add();
  const player = await platform.createPlayer();
  await platform.moveTo("2027-01-20T12:05:00.000Z");
  await platform.settle(player, { chargedAt: "2027-01-20T11:59:59.000Z" });
  await platform.untilDelivered();
  expect(await platform.readValues(player)).toEqual({});
  await platform.settle(player, { chargedAt: "2027-01-20T12:00:00.000Z" });
  await platform.untilDelivered();
  expect(await platform.readValues(player)).toEqual({ "Night Owl permanent": 1 });
});

describe("The number of achievements", () => {
  // [test:achievements/fr-011#1]
  it("The 31st permanent and the seventh other achievement of a season are refused", async () => {
    const permanent = Array.from({ length: 31 }, () => publish({}));
    const answers = (await Promise.all(permanent)).flat().toSorted();
    // All at the same moment, and still not one too many.
    expect(answers).toEqual([
      ...Array.from({ length: 30 }, () => "accepted"),
      "period limit_reached",
    ]);

    for (let number = 1; number <= 5; number += 1) await platform.add({ period: SEASON });
    // Partly in January and partly in February.
    await platform.add({ period: window("2027-01-30", "2027-02-03") });
    expect(await publish({ period: SEASON })).toEqual(["period limit_reached"]);
    expect(await publish({ period: window("2027-01-25", "2027-01-26") })).toEqual([
      "period limit_reached",
    ]);
    expect(await publish({ period: window("2027-02-10", "2027-02-11") })).toEqual([
      "period limit_reached",
    ]);
    // March has only the five of every season so far.
    expect(await publish({ period: window("2027-03-01", "2027-03-31") })).toEqual(["accepted"]);
  });

  // [test:achievements/fr-011-withdrawn#1]
  it("A seventh achievement for a season in which one of six was withdrawn", async () => {
    const ids = [];
    for (let number = 1; number <= 6; number += 1) ids.push(await platform.add({ period: SEASON }));
    expect(await platform.publishVersion(ids[0] ?? "", 2, null)).toEqual(["accepted"]);
    expect(await publish({ period: SEASON })).toEqual(["period limit_reached"]);
    expect(await publish({ period: window("2027-02-01", "2027-02-08") })).toEqual(["accepted"]);
    await platform.moveTo("2027-03-01T00:00:00.000Z");
    expect(await publish({ period: SEASON })).toEqual(["accepted"]);
    expect(await publish({ period: SEASON })).toEqual(["period limit_reached"]);
  });

  // [test:achievements/sc-002#1]
  it("Gold in all achievements of a season gives 8400 stitches and 6 boosters", async () => {
    for (let number = 1; number <= 6; number += 1) await platform.add({ period: SEASON });
    expect(await publish({ period: SEASON })).toEqual(["period limit_reached"]);
    const player = await platform.createPlayer();
    for (let number = 1; number <= 4; number += 1) await platform.settle(player);
    await platform.untilDelivered();
    const { stitches, boosters } = await platform.readRewards(player);
    expect(stitches).toBe(8400);
    expect(boosters.filter((kind) => kind === "loyalty")).toHaveLength(6);
  });
});

// [test:achievements/fr-012#1]
it("A new text is accepted, and a new threshold is refused", async () => {
  const id = await platform.add();
  const text = { title: { en: "Night Knitter" }, description: { en: "New." }, sortOrder: 7 };
  expect(await platform.publishVersion(id, 2, describeAchievement(text))).toEqual(["accepted"]);
  const refused: [Partial<AchievementDocument>, string][] = [
    [{ thresholds: { bronze: 1, silver: 2, gold: 4 } }, "thresholds not_changeable"],
    [{ metric: "active_days" }, "metric not_changeable"],
    [{ gameId: GAME_ID }, "gameId not_changeable"],
    [{ period: SEASON }, "period not_changeable"],
  ];
  for (const [change, answer] of refused) {
    const document = describeAchievement({ ...text, title: { en: "Never" }, ...change });
    expect(await platform.publishVersion(id, 3, document)).toEqual([answer]);
  }
  expect(await platform.readList()).toMatchObject([
    { title: "Night Knitter", description: "New.", tiers: [{}, {}, { threshold: 3 }] },
  ]);
});

// [test:achievements/fr-013#1]
it("A withdrawn achievement disappears, and its unlocked tiers stay", async () => {
  const id = await platform.add();
  const [player, idle] = [await platform.createPlayer(), await platform.createPlayer()];
  await platform.settle(player);
  await platform.untilDelivered();
  await platform.moveTo("2027-01-21T12:00:00.000Z");
  expect(await platform.publishVersion(id, 2, null)).toEqual(["accepted"]);
  expect(await platform.readList(player)).toMatchObject([{ state: "ended", value: 1 }]);
  expect(await platform.readList(idle)).toEqual([]);
  expect(await platform.readList()).toEqual([]);
  expect(await platform.readRewards(player)).toMatchObject({ stitches: 100 });
  expect(await platform.publishVersion(id, 3, describeAchievement())).toEqual([" not_changeable"]);
});

// [test:achievements/fr-013-open#1]
it("An achievement is withdrawn while a session is open", async () => {
  const id = await platform.add();
  const player = await platform.createPlayer();
  await platform.outbox.stop();
  await platform.settle(player, { chargedAt: "2027-01-20T12:00:00.000Z" });
  await platform.moveTo("2027-01-20T12:10:00.000Z");
  await platform.publishVersion(id, 2, null);
  // Charged before the withdrawal as well, but settled after it.
  await platform.moveTo("2027-01-20T12:11:00.000Z");
  await platform.settle(player, { chargedAt: "2027-01-20T12:05:00.000Z" });
  platform.outbox.start();
  await platform.untilDelivered();
  expect(await platform.readValues(player)).toEqual({ "Night Owl permanent": 1 });
  expect(await platform.readTiers(player)).toEqual(["Night Owl permanent bronze"]);
});

// [test:achievements/fr-020#1]
it("The ten first achievements are there after the start", async () => {
  await platform.applyFirstSet();
  const titles = async () => (await platform.readList()).map(({ title }) => title);
  // Dungeon Run is missing, and the arcade does not offer three games yet.
  const first = [
    "Warming Up",
    "Steady Hands",
    "Champion",
    "Regular",
    "Climber",
    "Contender",
    "Opening Week",
  ];
  expect(await titles()).toEqual(first);
  await platform.games.publishGame("dungeon-run");
  await platform.games.publishGame("memory-grid");
  await platform.moveTo("2027-01-23T08:00:00.000Z");
  await platform.applyFirstSet();
  const list = await platform.readList();
  const rows = list.map(({ title, metric, period: { kind }, tiers }) => [
    title,
    metric,
    kind,
    ...tiers.map(({ threshold }) => threshold),
  ]);
  expect(rows).toEqual([
    ["Warming Up", "settled_sessions", "permanent", 10, 100, 500],
    ["Steady Hands", "best_performance", "permanent", 500, 750, 950],
    ["Well Travelled", "distinct_games", "permanent", 1, 2, 3],
    ["Champion", "tournaments_won", "permanent", 1, 3, 10],
    ["Deep Delver", "settled_sessions", "permanent", 5, 50, 200],
    ["All-Rounder", "distinct_games", "season", 1, 2, 3],
    ["Regular", "active_days", "season", 5, 12, 20],
    ["Climber", "level_reached", "season", 5, 15, 30],
    ["Contender", "tournaments_entered", "season", 1, 3, 8],
    ["Opening Week", "best_performance", "window", 400, 650, 900],
  ]);
  const limits = list.filter((each) => each.gameId !== null || each.minimumPerformance !== null);
  expect(limits.map((each) => [each.title, each.gameId, each.minimumPerformance])).toEqual([
    ["Deep Delver", "dungeon-run", null],
    ["All-Rounder", null, 600],
    ["Opening Week", "meteor-rush", null],
  ]);
  // The seven days after the first start, which a later one does not move.
  expect(list.at(-1)?.period).toMatchObject({
    startsAt: "2027-01-21T00:00:00.000Z",
    endsAt: "2027-01-28T00:00:00.000Z",
  });
});

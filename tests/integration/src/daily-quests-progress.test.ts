import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

import { FIXED, startQuests, summarize, type TestQuests } from "./daily-quests-fixtures.ts";
import { findBreaches } from "./properties/invariants.ts";

let platform: TestQuests;
beforeAll(async () => {
  platform = await startQuests();
});
afterAll(() => platform[Symbol.asyncDispose]());
beforeEach(() => platform.moveTo("2027-01-14T12:00:00.000Z"));

const readProgress = async (player: string): Promise<number[]> =>
  (await platform.read(player)).quests.map(({ progress }) => progress);

// [test:daily-quests/fr-010#1]
it("Refunded, open and demo sessions do not count, and one that was left early does", async () => {
  const player = await platform.createPlayer();
  // A demo never reaches the platform, so these are the only sessions without a result that it can know.
  await platform.openPaidSession(player);
  await platform.endSession(player);
  await platform.openPaidSession(player);
  expect(await readProgress(player)).toEqual([0, 0, 0]);

  await platform.play(
    player,
    { performance: 990, chargedAt: "2027-01-13T23:59:59.999Z" },
    { performance: 120, outcome: "abandoned" },
  );
  expect(await readProgress(player)).toEqual([1, 120, 120]);
});

// [test:daily-quests/fr-011-together#1]
it("One session fulfils all three quests", async () => {
  const player = await platform.createPlayer();
  await platform.play(player, { performance: 450 });
  expect(await platform.readPaid(player)).toEqual([]);
  platform.clock.moveBy(60_000);
  const [session] = await platform.play(player, { performance: 990 });
  const { quests } = await platform.read(player);
  expect(quests.map(({ state, progress }) => [state, progress])).toEqual([
    ["completed", 2],
    ["completed", 1000],
    ["completed", 500],
  ]);
  const news = await platform.read(player, `?gameSessionId=${session?.gameSessionId}`);
  expect(news.quests.map(summarize)).toEqual(FIXED);
  expect(await platform.readPaid(player)).toHaveLength(3);
});

// [test:daily-quests/fr-012#1]
it("Completed quests pay 60, 90 and 150 stitches and their XP", async () => {
  const player = await platform.createPlayer();
  await platform.play(player, { performance: 1000 }, { performance: 10 });
  const paid = await platform.readPaid(player);
  const common = { beads: 0, items: [], xp: [50], seasons: ["2027-01"] };
  expect(paid).toEqual([
    expect.objectContaining({ ...common, stitches: 60 }),
    expect.objectContaining({ ...common, stitches: 90 }),
    expect.objectContaining({ ...common, stitches: 150 }),
  ]);
  expect(await platform.balances(player)).toEqual({ beads: 1000, stitches: 300 });
});

// [test:daily-quests/fr-013#1]
it("A repeated report changes nothing", async () => {
  const player = await platform.createPlayer();
  const sessions = await platform.play(player, { performance: 600 }, { performance: 100 });
  const before = [await platform.read(player), await platform.readPaid(player)];
  expect(before[1]).toHaveLength(2);
  await Promise.all(sessions.toReversed().map((session) => platform.report(player, session)));
  await Promise.all([platform.read(player), platform.read(player)]);
  await platform.untilDelivered();
  expect([await platform.read(player), await platform.readPaid(player)]).toEqual(before);
  const breaches = await findBreaches(platform.database, [player], { sessions: "stand-ins" });
  expect(breaches).toEqual([]);
});

// [test:daily-quests/fr-013-rollback#1]
it("The XP of a quest is refused after its stitches were granted", async () => {
  await using arena = await startQuests();
  const player = await arena.createPlayer();
  arena.failXp(true);
  const [session] = await arena.store(player, [{ performance: 600 }]);
  if (session === undefined) throw new Error("There is no session");
  await arena.report(player, session);
  await expect.poll(() => arena.logs()).toContain("a delivery failed");
  // Not even the quests are there, because the same transaction created them.
  expect(await arena.readStored(player)).toEqual([]);
  expect((await arena.request("GET", "/v1/quests", { player })).status).toBe(500);
  expect(await arena.readStored(player)).toEqual([]);
  expect(await arena.readPaid(player)).toEqual([]);
  expect(await arena.balances(player)).toEqual({ beads: 1000, stitches: 0 });

  arena.failXp(false);
  arena.clock.moveBy(60 * 60 * 1000);
  arena.outbox.wake();
  await expect.poll(() => arena.readPaid(player)).toHaveLength(1);
  expect((await arena.read(player)).quests.map(({ progress }) => progress)).toEqual([1, 600, 500]);
  expect(await arena.balances(player)).toEqual({ beads: 1000, stitches: 150 });
});

import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

import { startQuests, type TestQuests } from "./daily-quests-fixtures.ts";

let platform: TestQuests;
beforeAll(async () => {
  platform = await startQuests();
});
afterAll(() => platform[Symbol.asyncDispose]());
beforeEach(() => platform.moveTo("2027-01-14T12:00:00.000Z"));

// [test:daily-quests/fr-016#1]
it("At midnight unfinished quests end and new ones are there", async () => {
  const player = await platform.createPlayer();
  await platform.play(player, { performance: 400 });
  await platform.moveTo("2027-01-14T23:59:59.999Z");
  const old = await platform.read(player);
  expect(old.quests.map(({ progress }) => progress)).toEqual([1, 400, 400]);

  await platform.moveTo("2027-01-15T00:00:00.000Z");
  const today = await platform.read(player);
  expect(today).toMatchObject({ day: "2027-01-15", endsAt: "2027-01-16T00:00:00.000Z" });
  expect(today.quests.map(({ progress }) => progress)).toEqual([0, 0, 0]);
  expect(await platform.replace(player, old.quests[0]?.id ?? "")).toMatchObject({
    status: 409,
    code: "quest_day_over",
  });

  // What is charged now completes nothing of yesterday.
  await platform.play(player, { performance: 450 });
  expect(await platform.readPaid(player)).toEqual([]);
  expect((await platform.read(player)).quests.map(({ progress }) => progress)).toEqual([
    1, 450, 450,
  ]);
});

// [test:daily-quests/fr-016-late#1]
it("A session charged at 23:55 is settled at 00:05", async () => {
  await platform.moveTo("2027-01-31T23:55:00.000Z");
  const player = await platform.createPlayer();
  const hard = await platform.readOne(player, "hard");
  await platform.moveTo("2027-02-01T00:05:00.000Z");
  const today = await platform.read(player);
  const chargedAt = "2027-01-31T23:55:00.000Z";
  const [session] = await platform.play(player, { performance: 600, chargedAt });

  expect(await platform.readPaid(player)).toEqual([
    expect.objectContaining({
      questId: hard.id,
      stitches: 150,
      xp: [50],
      seasons: ["2027-01"],
      occurredAt: chargedAt,
    }),
  ]);
  expect(await platform.read(player)).toEqual(today);
  // The result of the session still names what it completed.
  const news = await platform.read(player, `?gameSessionId=${session?.gameSessionId}`);
  expect(news.quests).toMatchObject([{ id: hard.id, day: "2027-01-31", state: "completed" }]);
});

// [test:daily-quests/fr-013-retention#1]
it("A report waits for 36 days, and its quests were completed meanwhile", async () => {
  await using arena = await startQuests();
  const player = await arena.createPlayer();
  await arena.outbox.stop();
  const [session] = await arena.store(player, [{ performance: 1000 }]);
  if (session === undefined) throw new Error("There is no session");
  await arena.report(player, session);
  await arena.read(player);
  const paid = await arena.readPaid(player);
  expect(paid).toHaveLength(2);

  await arena.moveTo("2027-02-19T12:00:00.000Z");
  expect(await arena.removeOldDays()).toEqual({ days: 0 });
  arena.outbox.start();
  await arena.untilDelivered();
  expect(await arena.readPaid(player)).toEqual(paid);
  expect(await arena.readStored(player)).toHaveLength(3);

  // Now nothing refers to this day any more. One that is 35 days old stays.
  await arena.moveTo("2027-02-18T12:00:00.000Z");
  expect(await arena.removeOldDays()).toEqual({ days: 0 });
  await arena.moveTo("2027-02-19T12:00:00.000Z");
  expect(await arena.removeOldDays()).toEqual({ days: 1 });
  expect(await arena.readStored(player)).toEqual([]);
});

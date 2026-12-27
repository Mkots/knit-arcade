import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { startQuests, type TestQuests } from "./daily-quests-fixtures.ts";

const GAMES = ["alpha", "bravo", "comet", "delta"];

let platform: TestQuests;
beforeAll(async () => {
  platform = await startQuests(GAMES);
});
afterAll(() => platform[Symbol.asyncDispose]());
beforeEach(() => platform.moveTo("2027-01-14T12:00:00.000Z"));

// [test:daily-quests/fr-014#1]
describe("One replacement a day, and none for a completed quest", () => {
  it("whatever is tried afterwards", async () => {
    const player = await platform.createPlayer();
    await platform.play(player, { performance: 600 });
    const [easy, medium, hard] = (await platform.read(player)).quests;
    const refused = await platform.replace(player, hard?.id ?? "");
    expect(refused).toMatchObject({ status: 409, code: "quest_completed" });
    expect((await platform.read(player)).replacementAvailable).toBe(true);

    expect(await platform.replace(player, medium?.id ?? "")).toMatchObject({ status: 200 });
    const after = await platform.read(player);
    expect(after.replacementAvailable).toBe(false);
    const again = await platform.replace(player, easy?.id ?? "");
    expect(again).toMatchObject({ status: 409, code: "replacement_used" });
    // The replaced quest is gone.
    const gone = await platform.replace(player, medium?.id ?? "");
    expect(gone).toMatchObject({ status: 404, code: "not_found" });
    expect(await platform.read(player)).toEqual(after);
  });

  it("only for the player's own quests and with a key", async () => {
    const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
    const { id } = await platform.readOne(player, "easy");
    expect(await platform.replace(other, id)).toMatchObject({ status: 404, code: "not_found" });
    const path = `/v1/quests/${id}/replace`;
    expect(await platform.request("POST", path, { player })).toMatchObject({ status: 400 });
    const guest = await platform.request("POST", path, { key: randomUUID() });
    expect(guest.status).toBe(401);
    expect((await platform.read(player)).replacementAvailable).toBe(true);
  });

  it("also if two are asked for at once", async () => {
    const player = await platform.createRegular();
    const { quests } = await platform.read(player);
    const answers = await Promise.all(quests.map(({ id }) => platform.replace(player, id)));
    expect(answers.filter(({ status }) => status === 200)).toHaveLength(1);
    expect(answers.filter(({ code }) => code === "replacement_used")).toHaveLength(2);
  });
});

// [test:daily-quests/fr-014-repeat#1]
it("The replacement is sent twice with the same key", async () => {
  const player = await platform.createRegular();
  const { quests } = await platform.read(player);
  const [easy, medium] = quests.map(({ id }) => id);
  const key = randomUUID();
  const send = () => platform.replace(player, easy ?? "", key);
  const answers = await Promise.all([send(), send(), send()]);
  const { quest } = answers.find(({ isRepetition }) => !isRepetition) ?? {};
  expect(quest?.id).toBeDefined();
  expect(answers.filter(({ isRepetition }) => isRepetition)).toHaveLength(2);
  for (const answer of answers) {
    expect(answer).toMatchObject({ status: 200, replacedQuestId: easy, quest });
  }
  const other = await platform.replace(player, medium ?? "", key);
  expect(other).toMatchObject({ status: 409, code: "idempotency_conflict" });

  // Also when the day has ended meanwhile.
  await platform.moveTo("2027-01-15T00:00:01.000Z");
  expect(await send()).toMatchObject({ status: 200, isRepetition: true, quest });
  expect((await platform.read(player)).replacementAvailable).toBe(true);
});

// [test:daily-quests/fr-014-race#1]
it("A completing session is settled just before the replacement of its quest", async () => {
  const player = await platform.createPlayer();
  const { id } = await platform.readOne(player, "hard");
  const [session] = await platform.store(player, [{ performance: 600 }]);
  if (session === undefined) throw new Error("There is no session");
  // Its report did not arrive yet.
  const answer = await platform.replace(player, id);
  expect(answer).toMatchObject({ status: 409, code: "quest_completed" });
  const paid = await platform.readPaid(player);
  expect(paid.map(({ questId }) => questId)).toEqual([id]);

  await platform.report(player, session);
  await platform.untilDelivered();
  expect(await platform.readPaid(player)).toEqual(paid);
  expect(await platform.read(player)).toMatchObject({ replacementAvailable: true });
});

// [test:daily-quests/fr-014-none#1]
it("Every other kind is switched off or impossible", async () => {
  await using arena = await startQuests(["alpha"]);
  expect(await arena.setTemplate("favourite_game", 2, { enabled: false })).toEqual(["accepted"]);
  const player = await arena.createRegular();
  const before = await arena.read(player);
  const answer = await arena.replace(player, before.quests[1]?.id ?? "");
  expect(answer).toMatchObject({ status: 409, code: "no_other_quest" });
  expect(await arena.read(player)).toEqual(before);
  expect(before.replacementAvailable).toBe(true);
});

// [test:daily-quests/fr-015#1]
it("The new quest has the same difficulty, another kind and no progress", async () => {
  for (const difficulty of ["easy", "medium", "hard"] as const) {
    const player = await platform.createRegular();
    // Below every target, and in every game.
    await platform.play(player, ...GAMES.map((gameId) => ({ gameId, performance: 1 })));
    const before = await platform.read(player);
    const open = before.quests.find((quest) => quest.difficulty === difficulty);
    if (open?.state !== "open") continue;
    const { quest, status } = await platform.replace(player, open.id);
    expect(status).toBe(200);
    expect(quest).toMatchObject({ difficulty, progress: 0, state: "open", day: "2027-01-14" });
    expect(before.quests.map(({ kind }) => kind)).not.toContain(quest?.kind);
    const after = await platform.read(player);
    expect(after.quests).toEqual(before.quests.map((each) => (each.id === open.id ? quest : each)));
  }
});

// [test:daily-quests/fr-015-open-session#1]
it("A quest is replaced while a paid session is open", async () => {
  const player = await platform.createPlayer();
  const { id } = await platform.readOne(player, "hard");
  const chargedAt = platform.clock().toISOString();
  platform.clock.moveBy(1000);
  const { quest } = await platform.replace(player, id);
  if (quest === undefined) throw new Error("Nothing was replaced");
  const gameId = quest.game?.id ?? "alpha";
  platform.clock.moveBy(1000);

  await platform.play(player, { gameId, performance: 400, chargedAt });
  const readProgress = async () =>
    (await platform.read(player)).quests.map(({ progress }) => progress);
  expect(await readProgress()).toEqual([1, 400, 0]);
  await platform.play(player, { gameId, performance: 400 });
  expect(await readProgress()).toEqual([2, 800, 1]);
});

import type { Quest } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { FIXED, startQuests, type TestQuests } from "./daily-quests-fixtures.ts";

const GAMES = ["alpha", "bravo", "comet", "delta"];

let platform: TestQuests;
beforeAll(async () => {
  platform = await startQuests(GAMES);
});
afterAll(() => platform[Symbol.asyncDispose]());

/** A regular player with a quest for a game, as most of them have one. */
async function findNamed(difficulty?: Quest["difficulty"]) {
  for (;;) {
    const player = await platform.createRegular();
    const { quests } = await platform.read(player);
    const quest = quests.find(
      (each) => each.game !== null && (difficulty ?? each.difficulty) === each.difficulty,
    );
    if (quest?.game) return { player, quest, gameId: quest.game.id };
  }
}

// [test:daily-quests/fr-008#1]
describe("Every quest can be fulfilled", () => {
  it("Sessions with the smallest stake complete quests", async () => {
    const player = await platform.createPlayer();
    await platform.play(
      player,
      { stake: 10, performance: 500 },
      { stake: 10, performance: 500, outcome: "completed" },
    );
    const { quests } = await platform.read(player);
    expect(quests.map(({ state }) => state)).toEqual(["completed", "completed", "completed"]);
  });

  it("No game is offered", async () => {
    for (const gameId of GAMES) await platform.setGame(gameId, { state: "hidden" });
    const player = await platform.createPlayer();
    expect(await platform.read(player)).toMatchObject({ quests: [], replacementAvailable: false });
    expect(await platform.readStored(player)).toEqual([]);
    for (const gameId of GAMES) await platform.setGame(gameId);
    expect(await platform.readShort(player)).toEqual(FIXED);
    expect(await platform.read(player)).toMatchObject({ replacementAvailable: true });
  });
});

// [test:daily-quests/fr-009#1]
describe("The game of an unfinished quest is hidden at noon", () => {
  it("and another quest of the same difficulty takes its place", async () => {
    const { player, quest, gameId } = await findNamed();
    const before = await platform.read(player);
    await platform.setGame(gameId, { state: "hidden" });
    const after = await platform.read(player);
    const added = after.quests.find(({ difficulty }) => difficulty === quest.difficulty);
    expect(added).toMatchObject({ progress: 0, state: "open" });
    expect(added?.id).not.toBe(quest.id);
    expect(before.quests.map(({ kind }) => kind)).not.toContain(added?.kind);
    for (const { game } of after.quests) expect(game?.id).not.toBe(gameId);
    // The player can still replace one of them.
    expect(after.replacementAvailable).toBe(true);
    const stored = await platform.readStored(player);
    expect(stored.filter(({ state }) => state === "exchanged").map(({ kind }) => kind)).toContain(
      quest.kind,
    );
    expect(await platform.read(player)).toEqual(after);
    await platform.setGame(gameId);
  });

  it("but a completed one stays", async () => {
    const { player, quest, gameId } = await findNamed("easy");
    await platform.play(player, ...Array.from({ length: 3 }, () => ({ gameId, performance: 900 })));
    await platform.setGame(gameId, { state: "hidden" });
    const easy = await platform.readOne(player, "easy");
    expect(easy).toMatchObject({ id: quest.id, state: "completed", game: { id: gameId } });
    await platform.setGame(gameId);
  });
});

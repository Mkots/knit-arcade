import { afterAll, beforeAll, expect, it } from "vitest";

import { startQuests, type TestQuests } from "./daily-quests-fixtures.ts";

let platform: TestQuests;
beforeAll(async () => {
  platform = await startQuests();
});
afterAll(() => platform[Symbol.asyncDispose]());

// [test:daily-quests/fr-020#1]
it("Export and deletion of the account include quests", async () => {
  const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
  await platform.play(player, { performance: 600 });
  await platform.play(other, { performance: 600 });
  const common = { day: "2027-01-14", game: null, reason: "first_steps" };
  expect(await platform.exportQuests(player)).toEqual([
    {
      ...common,
      difficulty: "easy",
      kind: "play_sessions",
      target: 2,
      progress: 1,
      state: "open",
      completedAt: null,
    },
    {
      ...common,
      difficulty: "medium",
      kind: "total_performance",
      target: 1000,
      progress: 600,
      state: "open",
      completedAt: null,
    },
    {
      ...common,
      difficulty: "hard",
      kind: "reach_performance",
      target: 500,
      progress: 500,
      state: "completed",
      completedAt: "2027-01-14T12:00:00.000Z",
    },
  ]);

  const [late] = await platform.store(player, [{ performance: 900 }]);
  if (late === undefined) throw new Error("There is no session");
  await platform.close(player);
  await platform.report(player, late);
  // The report is done with, and holds up nobody.
  await platform.play(other, { performance: 600 });
  expect(await platform.readStored(player)).toEqual([]);
  expect(await platform.readPaid(player)).toHaveLength(1);
  expect(await platform.readPaid(other)).toHaveLength(3);
});

import { expect, it } from "vitest";

import { describeQuest, describeQuestReward } from "./quest-text.ts";

it("puts the number and the game into the text of a quest", () => {
  const text = "Reach a performance of {target} in {game}";
  const quest = { text, target: 1550, game: { id: "dungeon-run", title: "Dungeon {target} Run" } };
  expect(describeQuest(quest, "en")).toBe("Reach a performance of 1,550 in Dungeon {target} Run");
});

it("names both parts of a reward", () => {
  expect(describeQuestReward({ stitches: 150, xp: 50 }, "en")).toEqual(["150 stitches", "50"]);
});

import { randomUUID } from "node:crypto";

import { applyShippedDefinitions } from "@knit-arcade/api/administration";
import { createQuestTemplateKind } from "@knit-arcade/api/daily-quests";
import { QUEST_KINDS } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startQuests, type TestQuests } from "./daily-quests-fixtures.ts";

let platform: TestQuests;
beforeAll(async () => {
  platform = await startQuests(["alpha", "bravo", "comet"]);
});
afterAll(() => platform[Symbol.asyncDispose]());

// [test:daily-quests/fr-019-shipped#1]
it("The six built-in definitions are accepted one after the other at the first start", async () => {
  const read = () =>
    platform.database
      .selectFrom("platform.quest_template")
      .select(["kind", "version", "enabled"])
      .execute();
  const templates = await read();
  expect(templates.map(({ kind }) => kind).toSorted()).toEqual([...QUEST_KINDS].toSorted());
  expect(templates.every(({ enabled, version }) => enabled && version === 1)).toBe(true);
  // The next start finds them.
  await applyShippedDefinitions(platform, [createQuestTemplateKind(platform)]);
  expect(await read()).toEqual(templates);
});

// [test:daily-quests/fr-019#1]
describe("A text without its target and too few kinds are refused", () => {
  it("with every reason", async () => {
    const { setTemplate } = platform;
    expect(await setTemplate("play_sessions", 2, { text: "Play a lot" })).toEqual([
      "text.en placeholder_missing",
    ]);
    expect(await setTemplate("rare_game", 2, { text: "Play {target} times" })).toEqual([
      "text.en placeholder_missing",
    ]);
    expect(await setTemplate("play_sessions", 2, { text: "{target} of {game}" })).toEqual([
      "text.en placeholder_unknown",
    ]);
    const second = { kind: "rare_game", enabled: true, text: { en: "{target} {game}" } };
    expect(await platform.publish("quest-template", randomUUID(), 1, second)).toEqual([
      "kind not_unique",
    ]);
    const incomplete = { ...second, target: 5, text: { de: "{target} {game}" } };
    const reasons = await platform.publish("quest-template", randomUUID(), 1, incomplete);
    expect(reasons).toEqual([
      "text.en required",
      "text.de unknown_field",
      "target unknown_field",
      "kind not_unique",
    ]);
  });

  it("while three of the four basic kinds stay on", async () => {
    const { setTemplate } = platform;
    const today = await platform.createRegular();
    const before = await platform.read(today);
    expect(await setTemplate("play_sessions", 2, { enabled: false })).toEqual(["accepted"]);
    expect(await setTemplate("total_performance", 2, { enabled: false })).toEqual([
      "enabled too_few_kinds",
    ]);
    for (const kind of ["rare_game", "different_games"] as const) {
      expect(await setTemplate(kind, 2, { enabled: false })).toEqual(["accepted"]);
    }
    // Quests that exist stay, new ones have none of these kinds, and a new player still gets the fixed ones.
    expect(await platform.read(today)).toEqual(before);
    const later = await platform.read(await platform.createRegular());
    expect(later.quests.map(({ kind }) => kind).toSorted()).toEqual([
      "favourite_game",
      "reach_performance",
      "total_performance",
    ]);
    const [easy] = (await platform.read(await platform.createPlayer())).quests;
    expect(easy?.kind).toBe("play_sessions");
  });

  it("and a new text is shown at once", async () => {
    const text = "Gather {target} points of skill";
    expect(await platform.setTemplate("total_performance", 2, { text })).toEqual(["accepted"]);
    const { quests } = await platform.read(await platform.createRegular());
    expect(quests.find(({ kind }) => kind === "total_performance")?.text).toBe(text);
  });
});

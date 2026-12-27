import type { GameTime } from "@knit-arcade/game-module";
import { expect, it } from "vitest";

import dungeonRun from "./index.ts";
import type { Command, View } from "./messages.ts";
import { move, SEED, WAIT } from "./stand-ins.ts";

const NOW: GameTime = { elapsedMs: 0 };

/** Views and results after each of these, with a second of play between them. */
function playGame(seed: string, commands: readonly Command[]): unknown[] {
  let run = dungeonRun.create({ seed });
  return commands.map((command, index) => {
    const elapsedMs = index * 1000;
    const answer = dungeonRun.onCommand(run, command, { elapsedMs });
    if ("state" in answer) run = dungeonRun.tick?.(answer.state, { elapsedMs }) ?? answer.state;
    return { view: dungeonRun.view(run), result: dungeonRun.result(run), answer };
  });
}

// [test:dungeon-run/fr-003#1]
it("gives the same run twice for the same seed and commands, and another one for another seed", () => {
  const directions = ["right", "down", "down", "left", "up", "right", "down"] as const;
  const commands = Array.from({ length: 20 }, () => [...directions.map(move), WAIT]).flat();
  expect(playGame(SEED, commands)).toEqual(playGame(SEED, commands));
  const other = dungeonRun.create({ seed: "f".repeat(32) });
  const views = [dungeonRun.create({ seed: SEED }), other].map((run): View => dungeonRun.view(run));
  expect(views[0]).not.toEqual(views[1]);
});

// [test:dungeon-run/fr-012#1]
it.each([
  { kind: "move", direction: "up", score: 1000 },
  { kind: "move", direction: "up", to: { x: 6, y: 6 } },
  { kind: "wait", health: 10 },
  { kind: "move", direction: "up-left" },
  { kind: "move" },
  { kind: "score", score: 1000 },
  { hero: { x: 6, y: 6 } },
  "wait",
  null,
])("refuses the command %j of a changed client", (command) => {
  expect(dungeonRun.commandSchema.safeParse(command).success).toBe(false);
});

it("accepts a move in four directions, and waiting", () => {
  const commands = [move("up"), move("right"), move("down"), move("left"), WAIT];
  expect(commands.map((command) => dungeonRun.commandSchema.parse(command))).toEqual(commands);
});

// [test:dungeon-run/fr-012-ended#1]
it("refuses a command after the end of the run, and keeps outcome and score", () => {
  const started = dungeonRun.create({ seed: SEED });
  const ended = dungeonRun.tick?.({ ...started, chests: 1 }, { elapsedMs: 600_000 }) ?? started;
  expect(dungeonRun.status(ended).kind).toBe("defeated");
  const result = dungeonRun.result(ended);
  expect(result.score).toBe(40);
  for (const command of [WAIT, move("up"), move("right"), move("down"), move("left")]) {
    expect(dungeonRun.onCommand(ended, command, NOW)).toEqual({ rejected: "not_running" });
  }
  expect(dungeonRun.result(ended)).toEqual(result);
  const completed = { ...started, status: "completed" as const };
  expect(dungeonRun.onCommand(completed, WAIT, NOW)).toEqual({ rejected: "not_running" });
});

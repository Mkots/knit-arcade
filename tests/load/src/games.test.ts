import { createHash } from "node:crypto";

import dungeonRun from "@knit-arcade/dungeon-run-server";
import type { GameModule } from "@knit-arcade/game-module";
import memoryGrid from "@knit-arcade/memory-grid-server";
import meteorRush from "@knit-arcade/meteor-rush-server";
import { expect, it } from "vitest";

import { GAMES, type GameLoad } from "./games.ts";

const RUNS = 60;
const hash = (text: string): string => createHash("md5").update(text).digest("hex");

/** Plays with the real rules and gives the length of the session. */
function playOnce<State, Command, View>(
  rules: GameModule<State, Command, View>,
  { createBrain, commandEveryMs }: GameLoad,
  number: number,
): number {
  const brain = createBrain(hash(`player ${number}`));
  let state = rules.create({ seed: hash(`game ${number}`) });
  let elapsedMs = 0;
  brain.see(rules.view(state));
  const change = (next: State): void => {
    if (next === state) return;
    state = next;
    brain.see(rules.view(state));
  };
  while (rules.status(state).kind === "running") {
    elapsedMs += 1000 / (rules.tickRate ?? 1);
    if (elapsedMs % commandEveryMs === 0) {
      const command = rules.commandSchema.parse(brain.decide());
      const answer = rules.onCommand(state, command, { elapsedMs });
      if ("state" in answer) change(answer.state);
    }
    if (rules.status(state).kind === "running") change(rules.tick?.(state, { elapsedMs }) ?? state);
  }
  return elapsedMs;
}

function measureMean(load: GameLoad): number {
  const measure = <State, Command, View>(rules: GameModule<State, Command, View>): number => {
    const lengths = Array.from({ length: RUNS }, (_, number) => playOnce(rules, load, number));
    return lengths.reduce((sum, length) => sum + length, 0) / RUNS;
  };
  if (load.gameId === meteorRush.gameId) return measure(meteorRush);
  return load.gameId === memoryGrid.gameId ? measure(memoryGrid) : measure(dungeonRun);
}

it.each(GAMES)(
  "The players of $gameId play about as long as the load demands",
  { timeout: 60_000 },
  (load) => {
    const deviation = Math.abs(measureMean(load) / load.meanLengthMs - 1);
    expect(deviation).toBeLessThan(0.1);
  },
);

it("100 players send about 440 commands a second", () => {
  expect(GAMES.reduce((sum, { players }) => sum + players, 0)).toBe(100);
  const rate = GAMES.reduce((sum, game) => sum + (game.players * 1000) / game.commandEveryMs, 0);
  expect(rate).toBe(440);
});

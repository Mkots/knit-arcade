import { seedRandom } from "@knit-arcade/game-module";
import { expect, it } from "vitest";

import dungeonRun from "./index.ts";
import { viewSchema } from "./messages.ts";
import { play } from "./reference-players.ts";
import { startRun } from "./run.ts";
import { SEED } from "./stand-ins.ts";
import type { Run } from "./state.ts";

const SHOWN = [
  "chest",
  "chestOpen",
  "chests",
  "entrance",
  "floor",
  "health",
  "hero",
  "lastTurn",
  "monsters",
  "outcome",
  "score",
  "secondsLeft",
  "stairs",
  "turn",
  "turnsLeft",
  "walls",
];

/** Every state of a run that a careful player plays to its end. */
function playThrough(seed: string): Run[] {
  const states = [startRun(seed)];
  let random = seedRandom(seed);
  for (const run of states) {
    if (dungeonRun.status(run).kind !== "running") break;
    const decision = play("careful", dungeonRun.view(run), random);
    random = decision.random;
    const answer = dungeonRun.onCommand(run, decision.command, { elapsedMs: 0 });
    if ("state" in answer) states.push(answer.state);
  }
  return states;
}

const acting = (run: Run): boolean[] =>
  dungeonRun.view(run).monsters.map(({ actsNext }) => actsNext);

// [test:dungeon-run/fr-011#1]
it("shows the complete current floor, and never the seed or a later floor", () => {
  const states = playThrough(SEED);
  expect(states.at(-1)?.floor).toBe(5);
  const otherFuture = seedRandom("f".repeat(32));
  for (const run of states) {
    const view = dungeonRun.view(run);
    // The schema of the messages takes unknown fields away, so it would hide one that was added by mistake.
    expect(Object.keys(view).toSorted()).toEqual(SHOWN);
    expect(viewSchema.parse(view)).toEqual(view);
    expect(view.monsters).toHaveLength(run.monsters.length);
    // The next floors only depend on the random numbers. With others, the player sees and gets exactly the same.
    const elsewhere = { ...run, random: otherFuture };
    expect(dungeonRun.view(elsewhere)).toEqual(view);
    expect(dungeonRun.result(elsewhere)).toEqual(dungeonRun.result(run));
    const text = JSON.stringify(view);
    expect(text).not.toContain(SEED);
    for (const number of Object.values(run.random)) expect(text).not.toContain(String(number));
  }
});

it("says what a player needs to decide the next turn", () => {
  const view = dungeonRun.view({ ...startRun(SEED), turn: 270, playedMs: 540_000, health: 3 });
  expect(view).toMatchObject({ floor: 1, health: 3, turnsLeft: 30, secondsLeft: 60, score: 0 });
  // A beetle rests in the first turn on a floor and acts in the second one.
  expect(acting(startRun(SEED))).toEqual([true, true, false]);
  expect(acting({ ...startRun(SEED), turnOnFloor: 1 })).toEqual([true, true, true]);
});

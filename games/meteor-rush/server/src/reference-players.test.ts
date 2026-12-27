import { expect, it } from "vitest";

import meteorRush from "./index.ts";
import { type MeteorCommand, meteorCommandSchema } from "./messages.ts";
import { createReferencePlayer, type Skill } from "./reference-players.ts";
import { startRun } from "./run.ts";
import { playToTheEnd, seedOf } from "./test-runs.ts";

const RUNS = 1000;
const TIME_LIMIT_MS = 120_000;

interface Played {
  readonly performance: number;
  readonly commands: readonly MeteorCommand[];
  readonly step: number;
}

function play(skill: Skill, number: number): Played {
  const player = createReferencePlayer({ skill, seed: seedOf(2 ** 32 + number) });
  const commands: MeteorCommand[] = [];
  const end = playToTheEnd(startRun(seedOf(number)), (run) => {
    let steered = run;
    for (const command of player.next(meteorRush.view(run))) {
      commands.push(command);
      const answer = meteorRush.onCommand(steered, command, { elapsedMs: run.step * 50 });
      if ("state" in answer) steered = answer.state;
    }
    return steered;
  });
  return { performance: meteorRush.result(end).performance, commands, step: end.step };
}

function medianOf(skill: Skill): number {
  const performances = Array.from({ length: RUNS }, (_, number) => play(skill, number).performance);
  return performances.toSorted((a, b) => a - b)[RUNS / 2] ?? Number.NaN;
}

// [test:meteor-rush/fr-021#1]
it(
  "has three programs that play with a weak, an average and a strong result",
  () => {
    const medians = {
      weak: medianOf("weak"),
      average: medianOf("average"),
      strong: medianOf("strong"),
    };
    expect(medians.weak, "weak").toBeGreaterThanOrEqual(200);
    expect(medians.weak, "weak").toBeLessThanOrEqual(400);
    expect(medians.average, "average").toBeGreaterThanOrEqual(400);
    expect(medians.average, "average").toBeLessThanOrEqual(600);
    expect(medians.strong, "strong").toBeGreaterThanOrEqual(700);
    expect(medians.strong, "strong").toBeLessThanOrEqual(950);

    const { commands, step } = play("strong", 7);
    expect(play("strong", 7).commands).toEqual(commands);
    expect(commands.every((command) => meteorCommandSchema.safeParse(command).success)).toBe(true);
    // A load test plays with them, and allows 10 commands in a second.
    expect(commands.length).toBeLessThanOrEqual(step / 2);
  },
  TIME_LIMIT_MS,
);

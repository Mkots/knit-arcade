import { checkProperty, timeLimit } from "@knit-arcade/properties";
import * as fc from "fast-check";
import { expect, it } from "vitest";

import meteorRush from "./index.ts";
import type { MeteorCommand } from "./messages.ts";
import { laneX, sharedLanes } from "./passage.ts";
import { advance, startRun, statusOf } from "./run.ts";
import type { Run } from "./state.ts";
import { playToTheEnd, seedOf } from "./test-runs.ts";

const CASES = 1000;
const TIME_LIMIT_MS = timeLimit(120_000);
/** From here on, a meteor cannot touch the ship any more. */
const PASSED_Y = 592 + 32;

/**
 * A player who reads the passages from the state, which no client can do. The place for a wave is a lane that is free in it and
 * in the next one, with the star that falls between both. From the moment the wave before has passed, the way there is free.
 */
function createInitiate(): (run: Run) => Run {
  const waves: { readonly meteor: number; readonly lanes: readonly number[] }[] = [];
  const starLanes = new Map<number, number>();
  let lastId = 0;
  return (run) => {
    const star = run.fallingStars.at(-1);
    const meteor = run.meteors.find(({ id }) => id > lastId);
    if (meteor !== undefined) {
      waves.push({ meteor: meteor.id, lanes: sharedLanes(run.passage, run.nextPassage) });
    }
    if (star !== undefined && star.id > lastId) starLanes.set(waves.length - 1, star.x);
    lastId = run.lastId;

    // Until a star is collected, the ship waits for it in the place of the wave before.
    const next = waves.findIndex(({ meteor: id }) =>
      run.meteors.some((candidate) => candidate.id === id && candidate.y < PASSED_Y),
    );
    const ahead = next === -1 ? waves.length - 1 : next;
    const waiting = run.fallingStars.find(({ x }) => x === starLanes.get(ahead - 1));
    const target = waiting?.x ?? starLanes.get(ahead) ?? nearest(run.shipX, waves[ahead]?.lanes);
    return { ...run, target };
  };
}

function nearest(shipX: number, lanes: readonly number[] = []): number {
  const [first = shipX] = lanes
    .map(laneX)
    .toSorted((a, b) => Math.abs(a - shipX) - Math.abs(b - shipX));
  return first;
}

// [test:meteor-rush/sc-001#1]
it(
  "lets the best score be reached with each of 1000 seeds",
  () => {
    for (let number = 0; number < CASES; number += 1) {
      const end = playToTheEnd(startRun(seedOf(number)), createInitiate());
      expect(end.hits, `Seed ${number}`).toBe(0);
      expect(meteorRush.result(end), `Seed ${number}`).toMatchObject({
        score: 2400,
        performance: 1000,
      });
    }
  },
  TIME_LIMIT_MS,
);

const commands: fc.Arbitrary<MeteorCommand> = fc.oneof(
  {
    weight: 5,
    arbitrary: fc.record({ kind: fc.constant("target"), x: fc.integer({ min: -50, max: 400 }) }),
  },
  fc.record({
    kind: fc.constant("target"),
    x: fc.double({ noNaN: true, noDefaultInfinity: true }),
  }),
  fc.constant<MeteorCommand>({ kind: "stop" }),
);

const plays = fc.record({
  seed: fc.integer({ min: 0, max: 2 ** 31 }).map(seedOf),
  /** What happens after how many steps. */
  moves: fc.array(fc.record({ after: fc.integer({ min: 1, max: 60 }), command: commands }), {
    maxLength: 120,
  }),
  continues: fc.integer({ min: 0, max: 20 }),
});

/** The run after the next step, with the command that belongs to it. */
function playStep(run: Run, command: MeteorCommand | undefined): Run {
  if (command === undefined) return advance(run);
  const answer = meteorRush.onCommand(run, command, { elapsedMs: run.step * 50 });
  return advance("state" in answer ? answer.state : run);
}

function checkLimits(run: Run, scoreBefore: number): number {
  const { score, performance } = meteorRush.result(run);
  if (score < scoreBefore || score > 2400) throw new Error(`The score ${score} is wrong`);
  if (performance < 0 || performance > 1000) throw new Error(`The performance is ${performance}`);
  return score;
}

const isContinuable = (run: Run): boolean => {
  const status = statusOf(run);
  return status.kind === "defeated" && status.continueAllowed;
};

// [test:meteor-rush/sc-002#1]
it(
  "keeps 1000 random runs inside of all limits",
  () =>
    checkProperty(
      "A run stays inside of its limits",
      { arbitrary: plays, cases: CASES },
      ({ seed, moves, continues }) => {
        const commandAt = new Map<number, MeteorCommand>();
        let at = 0;
        for (const { after, command } of moves) commandAt.set((at += after), command);

        let run = startRun(seed);
        let score = 0;
        // Each pass is one step, so 2400 of them have to be enough.
        for (let count = 0; count < 2400; count += 1) {
          run = playStep(run, commandAt.get(run.step));
          score = checkLimits(run, score);
          if (isContinuable(run) && run.hits < 3 + continues) run = meteorRush.continue(run);
        }
        expect(statusOf(run).kind).not.toBe("running");
        expect(run.step).toBeLessThanOrEqual(2400);
      },
    ),
  TIME_LIMIT_MS,
);

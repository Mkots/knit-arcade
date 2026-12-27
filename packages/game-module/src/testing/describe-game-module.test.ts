import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import type { GameModule } from "../module.ts";
import { nextInt, type Random, seedRandom } from "../random.ts";
import { describeGameModule, listRules } from "./describe-game-module.ts";

interface State {
  readonly random: Random;
  readonly dice: readonly number[];
  readonly lives: number;
  readonly elapsedMs: number;
}

const commandSchema = z.object({ kind: z.literal("roll") });
const viewSchema = z.object({
  dice: z.array(z.int()),
  lives: z.int(),
  hint: z.string().optional(),
});
type Command = z.infer<typeof commandSchema>;
type View = z.infer<typeof viewSchema>;
type Dice = GameModule<State, Command, View>;

/** Rolls a die until the sum is 20. A one costs a life. */
const dice: Dice = {
  contract: 1,
  gameId: "dice",
  version: "1.0.0",
  tickRate: 1,
  commandSchema,
  viewSchema,
  create: ({ seed }) => ({ random: seedRandom(seed), dice: [], lives: 1, elapsedMs: 0 }),
  onCommand: (state, _command, { elapsedMs }) => {
    if (state.dice.length >= 30) return { rejected: "no_dice_left" };
    const { value, random } = nextInt(state.random, 6);
    return {
      state: {
        random,
        dice: [...state.dice, value + 1],
        lives: state.lives - (value === 0 ? 1 : 0),
        elapsedMs,
      },
    };
  },
  tick: (state, { elapsedMs }) => ({ ...state, elapsedMs }),
  status: ({ dice: rolled, lives, elapsedMs }) => {
    if (sum(rolled) >= 20 || elapsedMs >= 60_000) return { kind: "completed" };
    return lives > 0 ? { kind: "running" } : { kind: "defeated", continueAllowed: true };
  },
  view: ({ dice: rolled, lives }) => ({ dice: [...rolled], lives }),
  result: ({ dice: rolled }) => ({
    score: sum(rolled),
    performance: Math.min(1000, sum(rolled) * 50),
    metrics: { rolls: rolled.length },
  }),
  continue: (state) => ({ ...state, lives: 1 }),
};

const player: Parameters<typeof listRules<State, Command, View>>[1] = {
  play: (): Command => ({ kind: "roll" }),
  commands: fc.constant<Command>({ kind: "roll" }),
};

/** Has no move left in a finished game, like someone who looks for a closed card when all are found. */
const attentivePlayer: typeof player = {
  ...player,
  play: ({ dice: rolled, lives }) => {
    if (sum(rolled) >= 20 || lives === 0) throw new Error("The game is over");
    return { kind: "roll" };
  },
};

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** The names of the rules that a module breaks. */
async function findBrokenRules(module: Dice, by = player): Promise<string[]> {
  const rules = listRules(module, by);
  const broken: string[] = [];
  for (const { name, check } of rules) {
    // One after the other, because a check watches what everything else in the process uses.
    // oxlint-disable-next-line no-await-in-loop
    await check().catch(() => broken.push(name));
  }
  return broken;
}

// [test:game-server/fr-003#1]
describe("The same seed and commands give the same result, and every other rule holds", () => {
  describeGameModule(dice, player);
});

// [test:game-server/fr-003-broken#1]
it.each<[string, Partial<Dice>, string]>([
  [
    "takes its luck from its own memory",
    (() => {
      let calls = 0;
      return {
        view: (state: State) => {
          calls += 1;
          return { ...dice.view(state), hint: String(calls) };
        },
      };
    })(),
    "gives equal views and results for the same seed, commands and times",
  ],
  [
    "looks at the clock",
    { create: (input) => ({ ...dice.create(input), elapsedMs: Math.min(0, Date.now()) }) },
    "neither changes its arguments nor uses a clock, chance, timers or the network",
  ],
  [
    "shows the seed",
    {
      // The seed is long gone, but a careless module would keep it.
      create: ({ seed }) => ({ ...dice.create({ seed }), seed }),
      view: (state) => ({ ...dice.view(state), hint: "seed" in state ? String(state.seed) : "" }),
    },
    "has views that fit their schema and size, and never contain the seed",
  ],
  [
    "has a performance above 1000",
    { result: (state) => ({ ...dice.result(state), performance: 1001 }) },
    "has a result with the right ranges in every state",
  ],
  [
    "stays defeated after a continue",
    { continue: (state) => state },
    "runs again after an allowed continue, with its time and at least its score",
  ],
  [
    "throws at JSON that it does not expect",
    {
      commandSchema: z.unknown().transform((value) => {
        if (value === null) throw new TypeError("Cannot read properties of null");
        return commandSchema.parse({ kind: "roll" });
      }),
    },
    "refuses any JSON without an error, and throws at no valid command",
  ],
  [
    "never ends without a command",
    { tick: (state) => state },
    "ends by itself within 600 seconds without a command, if it has steps",
  ],
])("names the broken rule if a module %s", async (_, change, rule) => {
  expect(await findBrokenRules({ ...dice, ...change })).toEqual([rule]);
});

it.each<[string, Partial<Dice>]>([
  [
    "changes its arguments",
    {
      onCommand: (state, command, time) => {
        Object.assign(state, { lives: state.lives });
        Object.assign(time, { elapsedMs: 0 });
        return dice.onCommand(state, command, time);
      },
    },
  ],
  [
    "rolls its own dice",
    { view: (state) => ({ ...dice.view(state), lives: Math.trunc(Math.random()) }) },
  ],
  [
    "hides that it uses the network",
    {
      status: (state) => {
        const isOnline = typeof fetch === "function";
        return isOnline ? dice.status(state) : { kind: "completed" };
      },
    },
  ],
])("finds a module that %s", async (_, change) => {
  expect(await findBrokenRules({ ...dice, ...change })).toContain(
    "neither changes its arguments nor uses a clock, chance, timers or the network",
  );
});

it("finds a module whose rate does not divide a second", async () => {
  expect(await findBrokenRules({ ...dice, tickRate: 3 })).toContain(
    "says who it is, and how its time passes",
  );
});

it("does not ask the player for a move once the game is over", async () => {
  expect(await findBrokenRules(dice, attentivePlayer)).toEqual([]);
});

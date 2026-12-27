import { type GameModule, nextInt, type Random, seedRandom } from "@knit-arcade/game-module";

import {
  COUNTER_GAME_VERSION,
  type CounterCommand,
  counterCommandSchema,
  type CounterView,
  counterViewSchema,
} from "./messages.ts";

interface CounterState {
  readonly random: Random;
  readonly luck: number;
  readonly count: number;
  readonly steps: number;
  readonly phase: CounterView["phase"];
  readonly performance: number;
}

/** What the module keeps outside of the heap. */
const buffers: Buffer[] = [];

const GOAL = 100;
const TICK_RATE = 10;
const MAX_STEPS = 600 * TICK_RATE;

/** Counts to 100. A tiny game for the tests of the Game Server. */
const counterGame: GameModule<CounterState, CounterCommand, CounterView> = {
  contract: 1,
  gameId: "counter",
  version: COUNTER_GAME_VERSION,
  tickRate: TICK_RATE,
  commandSchema: counterCommandSchema,
  viewSchema: counterViewSchema,

  create: ({ seed }) =>
    draw({
      random: seedRandom(seed),
      luck: 0,
      count: 0,
      steps: 0,
      phase: "playing",
      performance: 0,
    }),
  onCommand: (state, command) => {
    switch (command.kind) {
      case "add":
        return add(state, command.amount);
      case "lose":
        return { state: { ...state, phase: "lost" } };
      case "win":
        return { state: { ...state, phase: "won" } };
      case "overrate":
        return { state: { ...state, phase: "won", performance: 1001 } };
      case "throw":
        throw new Error("The counter is broken");
      case "crash":
        return process.exit(1);
      case "hang":
        for (;;);
      case "allocate":
        return allocate();
      case "buffer":
        buffers.push(Buffer.alloc(200 * 1024 ** 2, 1));
        return { state };
      default:
        return { rejected: "unknown_command" };
    }
  },
  tick: (state) => {
    const steps = state.steps + 1;
    return { ...state, steps, phase: steps >= MAX_STEPS ? "won" : state.phase };
  },
  status: ({ phase, steps }) => {
    if (phase === "lost") return { kind: "defeated", continueAllowed: steps < MAX_STEPS };
    return { kind: phase === "won" ? "completed" : "running" };
  },
  view: ({ count, steps, luck, phase }) => ({ count, steps, luck, phase }),
  result: ({ count, performance, steps }) => ({
    score: count,
    performance: performance > 0 ? performance : count * (1000 / GOAL),
    metrics: { steps },
  }),
  continue: (state) => ({ ...state, phase: "playing" }),
};

export default counterGame;

function add(
  state: CounterState,
  amount: number,
): { state: CounterState } | { rejected: "above_the_goal" } {
  const count = state.count + amount;
  if (count > GOAL) return { rejected: "above_the_goal" };
  return { state: draw({ ...state, count, phase: count === GOAL ? "won" : "playing" }) };
}

function draw(state: CounterState): CounterState {
  const { value, random } = nextInt(state.random, 1000);
  return { ...state, luck: value, random };
}

/** Fills arrays with numbers. A thread would ignore its limit here, and a process does not. */
function allocate(): never {
  const kept: number[][] = [];
  for (;;) kept.push(Array.from({ length: 100_000 }, (_, index) => index + kept.length));
}

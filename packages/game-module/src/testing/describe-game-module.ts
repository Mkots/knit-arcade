import { Buffer } from "node:buffer";
import { isDeepStrictEqual } from "node:util";

import * as fc from "fast-check";
import { it } from "vitest";

import {
  type GameModule,
  MAX_STATE_BYTES,
  moduleHeadSchema,
  rejectionSchema,
  resultSchema,
  statusSchema,
} from "../module.ts";
import { watch } from "./watch.ts";

interface Player<Command, View> {
  /** A program that plays to an end: its next command for this view, or nothing to let time pass. */
  readonly play: (view: View) => Command | undefined;
  /** Generates commands that `commandSchema` accepts, whether they make sense or not. */
  readonly commands: fc.Arbitrary<Command>;
}

interface Rule {
  readonly name: string;
  readonly check: () => Promise<void>;
}

/** What happens to a game: a command, or one step of time. */
type Event<Command> = { readonly command: Command } | "time";

const MAX_VIEW_BYTES = 32_768;
const MAX_SECONDS_WITHOUT_COMMAND = 600;
const MAX_EVENTS = 20_000;
/** How long a step takes for a module without steps. */
const WAITING_MS = 1000;

/** The shared tests of the contract. They run in the unit tests of every game. */
export function describeGameModule<State, Command, View>(
  module: GameModule<State, Command, View>,
  player: Player<Command, View>,
): void {
  // The caller puts its own `describe` around this if it has a requirement tag, because Specknit only finds a test or a suite there.
  for (const { name, check } of listRules(module, player)) {
    // oxlint-disable-next-line vitest/expect-expect, vitest/valid-title -- each check throws, and has the name of its rule
    it(`${module.gameId} ${name}`, check);
  }
}

/** Each rule of the contract with its check, which throws if the module breaks it. */
// [impl:game-server/fr-003#1]
export function listRules<State, Command, View>(
  module: GameModule<State, Command, View>,
  player: Player<Command, View>,
): readonly Rule[] {
  const events = fc.array(
    fc.oneof(
      player.commands.map((command): Event<Command> => ({ command })),
      fc.constant<Event<Command>>("time"),
    ),
    { maxLength: 60 },
  );
  const seeds = fc.string({
    unit: fc.integer({ min: 0, max: 15 }).map((digit) => digit.toString(16)),
    minLength: 32,
    maxLength: 32,
  });
  /** Calls `check` with generated games, and with those that `play` plays to an end. */
  const inGames = async (
    check: (seed: string, played: readonly Event<Command>[]) => void,
  ): Promise<void> => {
    await fc.assert(fc.property(seeds, events, (seed, played) => check(seed, played)));
    await fc.assert(
      fc.property(seeds, (seed) => check(seed, playToTheEnd(module, player, seed))),
      { numRuns: 10 },
    );
  };
  /** Calls `check` with every state of these games. */
  const inStates = (check: (state: State, seed: string) => void): Promise<void> =>
    inGames((seed, played) => {
      for (const { state } of run(module, seed, played)) check(state, seed);
    });

  return [
    {
      name: "says who it is, and how its time passes",
      // oxlint-disable-next-line typescript/require-await -- turns the error into a rejection, like the other checks
      check: async () => {
        moduleHeadSchema.parse(module);
      },
    },
    {
      name: "gives equal views and results for the same seed, commands and times",
      check: () =>
        inGames((seed, played) => {
          const first = describeGame(module, seed, played, (state) => state);
          const second = describeGame(module, seed, played, copy);
          demand(isDeepStrictEqual(first, second), "The same game went another way");
        }),
    },
    {
      name: "neither changes its arguments nor uses a clock, chance, timers or the network",
      check: () =>
        inGames((seed, played) => {
          Array.from(run(watch(module), seed, played));
        }),
    },
    {
      name: "has views that fit their schema and size, and never contain the seed",
      check: () =>
        inStates((state, seed) => {
          const view = module.view(state);
          module.viewSchema.parse(view);
          const text = JSON.stringify(view);
          demand(Buffer.byteLength(text) <= MAX_VIEW_BYTES, "The view is larger than 32 KB");
          demand(!text.includes(seed), "The view contains the seed");
        }),
    },
    {
      name: "has a result with the right ranges in every state",
      check: () =>
        inStates((state) => {
          resultSchema.parse(module.result(state));
        }),
    },
    {
      name: "runs again after an allowed continue, with its time and at least its score",
      check: () => inStates((state) => checkContinue(module, state)),
    },
    {
      name: "refuses any JSON without an error, and throws at no valid command",
      check: async () => {
        await fc.assert(
          fc.property(fc.jsonValue(), (value) => {
            module.commandSchema.safeParse(value);
          }),
        );
        await inGames((seed, played) => {
          for (const { rejected } of run(module, seed, played)) {
            if (rejected !== undefined) rejectionSchema.parse(rejected);
          }
        });
      },
    },
    {
      name: "ends by itself within 600 seconds without a command, if it has steps",
      check: () =>
        fc.assert(
          fc.property(seeds, (seed) => checkEndWithoutCommands(module, seed)),
          { numRuns: 5 },
        ),
    },
  ];
}

interface Moment<State> {
  readonly state: State;
  readonly rejected?: string;
}

/** Plays these events, until there are no more or the game is over. */
function* run<State, Command, View>(
  module: GameModule<State, Command, View>,
  seed: string,
  events: Iterable<Event<Command>>,
  pass: (state: State) => State = (state) => state,
): Generator<Moment<State>> {
  const stepMs = module.tickRate === undefined ? WAITING_MS : 1000 / module.tickRate;
  let moment: Moment<State> = { state: pass(module.create({ seed })) };
  let elapsedMs = 0;
  const isOver = (): boolean => statusSchema.parse(module.status(moment.state)).kind !== "running";
  yield moment;
  // Nobody is asked for a move in a game that is over.
  if (isOver()) return;
  for (const event of events) {
    if (event === "time") elapsedMs += stepMs;
    const { state, ...rest } = play(module, moment.state, event, elapsedMs);
    moment = { state: pass(state), ...rest };
    yield moment;
    if (isOver()) return;
  }
}

/** What follows from one event. */
function play<State, Command, View>(
  module: GameModule<State, Command, View>,
  state: State,
  event: Event<Command>,
  elapsedMs: number,
): Moment<State> {
  if (event === "time") return { state: module.tick?.(state, { elapsedMs }) ?? state };
  const command = module.commandSchema.parse(event.command);
  const answer = module.onCommand(state, command, { elapsedMs });
  return "state" in answer ? { state: answer.state } : { state, rejected: answer.rejected };
}

/** Lets `play` play, and returns what happened, so that the same game can be repeated. */
function playToTheEnd<State, Command, View>(
  module: GameModule<State, Command, View>,
  player: Player<Command, View>,
  seed: string,
): readonly Event<Command>[] {
  const events: Event<Command>[] = [];
  const seen: State[] = [];
  const isOver = (): boolean =>
    seen.slice(-1).some((state) => module.status(state).kind !== "running");
  function* decide(): Generator<Event<Command>> {
    // `run` asks for the next event before it looks at the status, and a finished game may have no move left.
    for (let count = 0; count < MAX_EVENTS && !isOver(); count += 1) {
      const [command] = seen.slice(-1).map((state) => player.play(module.view(state)));
      const event: Event<Command> = command === undefined ? "time" : { command };
      events.push(event);
      yield event;
    }
  }
  for (const { state } of run(module, seed, decide())) seen.push(state);
  const last = seen.at(-1);
  demand(
    last !== undefined && module.status(last).kind !== "running",
    `\`play\` did not reach an end within ${MAX_EVENTS} commands and steps`,
  );
  return events;
}

function describeGame<State, Command, View>(
  module: GameModule<State, Command, View>,
  seed: string,
  events: readonly Event<Command>[],
  pass: (state: State) => State,
): unknown {
  return [...run(module, seed, events, pass)].map(({ state, rejected }) => ({
    view: module.view(state),
    result: module.result(state),
    status: module.status(state),
    rejected,
  }));
}

function copy<State>(state: State): State {
  demand(
    Buffer.byteLength(JSON.stringify(state)) <= MAX_STATE_BYTES,
    "The state is larger than 256 KB",
  );
  return structuredClone(state);
}

function checkContinue<State, Command, View>(
  module: GameModule<State, Command, View>,
  state: State,
): void {
  const status = module.status(state);
  if (status.kind !== "defeated" || !status.continueAllowed) return;
  const continued = module.continue(state);
  demand(module.status(continued).kind === "running", "The game does not run after a continue");
  demand(
    module.result(continued).score >= module.result(state).score,
    "A continue lowered the score",
  );
}

function checkEndWithoutCommands<State, Command, View>(
  module: GameModule<State, Command, View>,
  seed: string,
): void {
  if (module.tickRate === undefined) return;
  const steps = Array.from<Event<Command>>({
    length: MAX_SECONDS_WITHOUT_COMMAND * module.tickRate,
  }).fill("time");
  let last: State | undefined;
  for (const { state } of run(module, seed, steps)) last = state;
  demand(
    last !== undefined && module.status(last).kind !== "running",
    "The game still runs after 600 seconds without a command",
  );
}

function demand(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

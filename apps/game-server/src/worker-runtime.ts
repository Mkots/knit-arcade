import {
  type AnyGameModule,
  rejectionSchema,
  resultSchema,
  statusSchema,
} from "@knit-arcade/game-module";
import { byteLength, MAX_VIEW_BYTES } from "@knit-arcade/play-protocol";

import type { Clock } from "./clock.ts";
import { createGameClock, type GameClock } from "./game-clock.ts";
import type { FinalResult, FromWorker, ToWorker } from "./worker-messages.ts";

interface RuntimeOptions {
  readonly module: AnyGameModule;
  readonly clock: Clock;
  readonly send: (message: FromWorker) => void;
}

/** One game. Its state never leaves the worker, only its view and its result do. */
interface Game {
  readonly session: string;
  readonly time: GameClock;
  state: unknown;
  isDefeated: boolean;
  isStateNew: boolean;
}

type ToSession = Exclude<ToWorker, { type: "alive?" | "create" }>;

/** Calls the module of a game for all its sessions, one message after the other, and checks each of its answers. */
// [impl:game-server/fr-002#1]
export function createWorkerRuntime(options: RuntimeOptions): (message: ToWorker) => void {
  const { send } = options;
  const games = new Map<string, Game>();

  function remove(game: Game): void {
    game.time.stop();
    games.delete(game.session);
  }

  /** An error of the module belongs to one session and ends only that one. */
  function guard(game: Game, run: () => void): void {
    try {
      run();
    } catch (error) {
      remove(game);
      send({ type: "session_failed", session: game.session, problem: describeProblem(error) });
    }
  }

  function create(session: string, seed: string): void {
    const game: Game = {
      session,
      time: createGameClock({
        clock: options.clock,
        tickRate: options.module.tickRate,
        onStep: (elapsedMs) => guard(game, () => makeStep(game, elapsedMs)),
        onStepsDone: () => guard(game, () => sendNewView(game)),
      }),
      state: undefined,
      isDefeated: false,
      isStateNew: false,
    };
    games.set(session, game);
    guard(game, () => {
      game.state = options.module.create({ seed });
      send({ type: "created", session, view: describeView(options.module, game) });
      game.time.start();
      settle(game);
    });
  }

  function makeStep(game: Game, elapsedMs: number): void {
    setState(game, options.module.tick?.(game.state, { elapsedMs }) ?? game.state);
    settle(game);
  }

  function sendNewView(game: Game): void {
    // The game may have ended during the last step.
    if (!game.isStateNew || !games.has(game.session)) return;
    send({ type: "view", session: game.session, view: describeView(options.module, game) });
  }

  /** Ends or stops the game if its rules say so. */
  function settle(game: Game): void {
    const status = statusSchema.parse(options.module.status(game.state));
    if (status.kind === "running") return;
    sendNewView(game);
    const news = { session: game.session, result: describeResult(options.module, game) };
    if (status.kind === "completed") {
      remove(game);
      send({ type: "completed", ...news });
    } else {
      game.isDefeated = true;
      game.time.stop();
      send({ type: "defeated", continueAllowed: status.continueAllowed, ...news });
    }
  }

  function apply(game: Game, seq: number, body: unknown): void {
    const { session } = game;
    const command = options.module.commandSchema.safeParse(body);
    if (!command.success || game.isDefeated) {
      const reason = command.success ? "not_running" : "invalid_command";
      send({ type: "rejected", session, seq, reason });
      return;
    }
    const time = { elapsedMs: game.time.elapsedMs() };
    const answer = options.module.onCommand(game.state, command.data, time);
    if ("rejected" in answer) {
      send({ type: "rejected", session, seq, reason: rejectionSchema.parse(answer.rejected) });
      return;
    }
    setState(game, answer.state);
    const view = game.isStateNew ? { view: describeView(options.module, game) } : {};
    send({ type: "applied", session, seq, ...view });
    settle(game);
  }

  function goOn(game: Game): void {
    if (!game.isDefeated) return;
    game.state = options.module.continue(game.state);
    const status = statusSchema.parse(options.module.status(game.state));
    if (status.kind !== "running") throw new RangeError("Not running after a continue");
    game.isDefeated = false;
    send({ type: "view", session: game.session, view: describeView(options.module, game) });
    game.time.start();
  }

  function finish(game: Game): void {
    // The rules were faster, and the first end stands.
    if (game.isDefeated) return;
    const result = describeResult(options.module, game);
    remove(game);
    send({ type: "finished", session: game.session, result });
  }

  function handle(game: Game, message: ToSession): void {
    switch (message.type) {
      case "command":
        return apply(game, message.seq, message.body);
      case "pause":
        return game.time.stop();
      case "run":
        return game.isDefeated ? undefined : game.time.start();
      case "continue":
        return goOn(game);
      case "finish":
        return finish(game);
      case "drop":
        return remove(game);
    }
  }

  return (message) => {
    if (message.type === "alive?") return send({ type: "alive" });
    if (message.type === "create") return create(message.session, message.seed);
    const game = games.get(message.session);
    // A message can cross with the end of its game.
    if (game !== undefined) guard(game, () => handle(game, message));
  };
}

function setState(game: Game, state: unknown): void {
  if (state === game.state) return;
  game.state = state;
  game.isStateNew = true;
}

function describeView(module: AnyGameModule, game: Game): string {
  // Only what the schema knows leaves the worker, whatever else the module put there.
  const view = JSON.stringify(module.viewSchema.parse(module.view(game.state)));
  if (byteLength(view) > MAX_VIEW_BYTES) throw new RangeError("The view is too large");
  game.isStateNew = false;
  return view;
}

function describeResult(module: AnyGameModule, game: Game): FinalResult {
  const result = resultSchema.parse(module.result(game.state));
  return { ...result, durationMs: game.time.elapsedMs() };
}

/** The kind and the place of an error. Its message could contain a command or a state. */
function describeProblem(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const place = error.stack?.split("\n").find((line) => /^\s+at /.test(line));
  return `${error.name}${place === undefined ? "" : ` ${place.trim()}`}`;
}

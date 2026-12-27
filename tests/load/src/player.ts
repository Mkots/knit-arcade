import { gameSessionSchema, startedGameSessionSchema } from "@knit-arcade/contracts";
import type { ServerMessage } from "@knit-arcade/play-protocol";
import { z } from "zod";

import { createCommandTimes } from "./command-times.ts";
import { connect } from "./connection.ts";
import type { Brain, GameLoad } from "./games.ts";
import { type Ask, toSample } from "./requests.ts";
import type { Sample } from "./samples.ts";

const STAKE = 10;
const CLIENT_VERSION = "1.0.0";
const SETTLEMENT_POLL_MS = 50;
const SETTLEMENT_TIMEOUT_MS = 10_000;

export interface Player {
  readonly cookie: string;
  readonly game: GameLoad;
  /** Leaves a game that lasts longer than this. */
  readonly longestMs?: number;
}

/** A paid session that was charged, and how far it got. */
export interface PlayedSession {
  readonly id: string;
  readonly chargedAt: number;
  startedAt?: number;
  /** When the Game Server said that the game was over. */
  endedAt?: number;
  /** When the settlement could be read. */
  settledAt?: number;
  /** When the connection ended although the game was not over. */
  lostAt?: number;
}

interface Recorder {
  readonly record: (sample: Sample) => void;
  /** How long after its planned instant a command left the generator. */
  readonly delay: (ms: number) => void;
  readonly session: (session: PlayedSession) => void;
}

export interface PlayDependencies {
  readonly web: string;
  readonly gameServer: string;
  readonly ask: Ask;
  readonly recorder: Recorder;
  readonly createSeed: () => string;
  /** Leaves the game at once. */
  readonly signal: AbortSignal;
  /** Holds a player back who was charged and has not connected yet. */
  readonly beforeConnection?: (player: Player) => Promise<void>;
}

/** Starts a paid session, plays it to its end and reads the settlement. Gives why there was none, if it could not start. */
// [impl:platform-quality/fr-006#1]
export async function playSession(
  player: Player,
  dependencies: PlayDependencies,
): Promise<{ readonly refused?: string }> {
  const { cookie, game, longestMs } = player;
  const { ask, recorder } = dependencies;
  const started = await ask({
    path: "/game-sessions",
    schema: startedGameSessionSchema,
    cookie,
    body: { gameId: game.gameId, stake: STAKE, tournamentId: null },
  });
  if (started.outcome !== "answered") {
    recorder.record(toSample("start", started));
    if (started.code === "insufficient_balance") {
      await ask({ path: "/wallet/refill", schema: z.unknown(), cookie, body: {} });
    }
    return { refused: started.code };
  }
  const { session, ticket } = started.value;
  if (ticket === null) throw new Error("A new session has no ticket");
  const played: PlayedSession = { id: session.id, chargedAt: started.at };
  recorder.session(played);
  await dependencies.beforeConnection?.(player);
  const end = Promise.withResolvers<void>();
  await Promise.all([
    playGame(
      { game, ticket, played, onEnd: end.resolve, ...(longestMs !== undefined && { longestMs }) },
      dependencies,
    ),
    readSettlementAfter(end.promise, { played, cookie }, dependencies),
  ]);
  return {};
}

interface Game {
  readonly game: GameLoad;
  readonly ticket: string;
  readonly played: PlayedSession;
  /** The game is over, or the connection is. */
  readonly onEnd: () => void;
  readonly longestMs?: number;
}

/** Plays until the connection ends. After an offer, the Game Server keeps it for two seconds longer than the game. */
async function playGame(
  { game, ticket, played, onEnd, longestMs }: Game,
  { web, gameServer, recorder, createSeed, signal }: PlayDependencies,
): Promise<void> {
  const brain = game.createBrain(createSeed());
  const times = createCommandTimes();
  const recordAll = (samples: readonly Sample[]): void => samples.forEach(recorder.record);
  const { send, closed } = connect(
    { url: gameServer, origin: web },
    {
      hello: {
        type: "hello",
        gameId: game.gameId,
        clientVersion: CLIENT_VERSION,
        mode: "paid",
        ticket,
      },
      receive: (message) => {
        const now = performance.now();
        recordAll(times.receive(message, now));
        if (message.type === "welcome") {
          played.startedAt = now;
          const { chargedAt: at } = played;
          recorder.record({ measure: "start", at, ms: now - at, outcome: "answered" });
          commands.start();
          if (signal.aborted) leave();
          else if (longestMs !== undefined) longest = setTimeout(leave, longestMs);
        }
        if (message.type === "ended") {
          played.endedAt = now;
          onEnd();
        }
        if (message.type === "ended" || message.type === "continue_offered") commands.stop();
        // Nobody in this test buys a continue.
        if (message.type === "continue_offered") send({ type: "exit" });
        showView(brain, message);
      },
    },
  );
  const leave = (): void => send({ type: "exit" });
  let longest: NodeJS.Timeout | undefined;
  signal.addEventListener("abort", leave);
  let seq = 0;
  const commands = repeat(game.commandEveryMs, (plannedAt) => {
    recorder.delay(performance.now() - plannedAt);
    recordAll(times.expire(performance.now()));
    const body = brain.decide();
    if (body === undefined) return;
    seq += 1;
    times.sent(seq, plannedAt);
    send({ type: "command", seq, body });
  });
  const reason = await closed;
  onEnd();
  clearTimeout(longest);
  signal.removeEventListener("abort", leave);
  commands.stop();
  const now = performance.now();
  recordAll(times.breakOff(now));
  if (played.endedAt === undefined) played.lostAt = now;
  if (played.startedAt === undefined) {
    const { chargedAt: at } = played;
    const code = reason ?? "connection_lost";
    recorder.record({ measure: "start", at, ms: now - at, outcome: "failed", code });
  }
}

function showView(brain: Brain, message: ServerMessage): void {
  if ("view" in message) brain.see(message.view);
}

/** Calls again and again at planned instants. A late call does not delay the ones after it. */
function repeat(everyMs: number, call: (plannedAt: number) => void) {
  let timer: NodeJS.Timeout | undefined;
  const plan = (at: number): void => {
    timer = setTimeout(
      () => {
        plan(at + everyMs);
        call(at);
      },
      Math.max(0, at - performance.now()),
    );
  };
  return {
    start: () => plan(performance.now() + everyMs),
    stop: () => clearTimeout(timer),
  };
}

interface Payer {
  readonly played: PlayedSession;
  readonly cookie: string;
}

/** Does not wait for the end of the connection, because the time counts from the message about the end. */
async function readSettlementAfter(
  end: Promise<void>,
  { played, cookie }: Payer,
  dependencies: PlayDependencies,
): Promise<void> {
  await end;
  if (played.endedAt !== undefined) await readSettlement(played, cookie, dependencies);
}

/** Asks more often than a page does, so that the time is exact. */
async function readSettlement(
  played: PlayedSession,
  cookie: string,
  { ask, recorder }: PlayDependencies,
): Promise<void> {
  const at = played.endedAt ?? performance.now();
  const end = at + SETTLEMENT_TIMEOUT_MS;
  const poll = async (): Promise<Sample> => {
    const path = `/game-sessions/${played.id}`;
    const answer = await ask({ path, schema: gameSessionSchema, cookie });
    const now = performance.now();
    if (answer.outcome !== "answered") return { ...toSample("settlement", answer), at };
    if (answer.value.state === "settled") {
      played.settledAt = now;
      return { measure: "settlement", at, ms: now - at, outcome: "answered" };
    }
    if (now > end) {
      return { measure: "settlement", at, ms: now - at, outcome: "failed", code: "timeout" };
    }
    await new Promise((resolve) => {
      setTimeout(resolve, SETTLEMENT_POLL_MS);
    });
    return poll();
  };
  recorder.record(await poll());
}

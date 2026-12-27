import type { SessionLeaseAnswer } from "@knit-arcade/contracts";
import type { ContinueOffer, ServerMessage } from "@knit-arcade/play-protocol";
import type { Logger } from "pino";

import type { Capacity, Place } from "./capacity.ts";
import type { Clock } from "./clock.ts";
import type { Command } from "./commands.ts";
import type { CommandRate } from "./message-limits.ts";
import type { Numbers } from "./numbers.ts";
import type { PlayConnection } from "./outbox.ts";
import type { Reports } from "./reports.ts";
import type { GameWorker } from "./supervisor.ts";
import type { Tickets } from "./tickets.ts";
import type { FinalResult, ToWorker } from "./worker-messages.ts";

/** The states of specs/022-game-server/data-model.md. */
type SessionState = "starting" | "running" | "paused" | "asking" | "offered" | "ended" | "failed";

type TimerName =
  | "forget"
  | "confirmation"
  | "limit"
  | "interruption"
  | "offer"
  | "lease"
  | "farewell";

/** One game session in the memory of this process. The game itself is in its worker. */
export interface RunningSession {
  /** The paid session on the platform, or a random identifier for a demo. */
  readonly key: string;
  readonly mode: "paid" | "demo";
  readonly gameId: string;
  readonly place: Place;
  state: SessionState;
  connection: PlayConnection | undefined;
  /** Every timer that this session waits for. */
  readonly timers: Map<TimerName, () => void>;

  readonly rate: CommandRate;
  /** Commands that arrived and wait for the one before them. */
  inbox: Command[];
  /** The number of the command that the worker has not answered yet. */
  pending: number | undefined;
  /** When this command arrived. */
  pendingSince: number;
  lastHandled: number;
  /** The newest view as JSON, and its number. */
  view: string | undefined;
  serverSeq: number;
  /** The page still has to get the complete state: after the start, or after a return. */
  greeting: "new" | "resumed" | undefined;

  lostAt: number | undefined;
  interruptionLeftMs: number;
  endsAt: number;
  /** The worker was asked for the end, and its answer decides. */
  isFinishing: boolean;

  /** What the session ends with, while a continue is asked for or offered. */
  defeat: FinalResult | undefined;
  offer: (Omit<ContinueOffer, "expiresInMs"> & { readonly expiresAt: number }) | undefined;
  /** Gets the answer of the platform to the question for an offer. */
  onOffer: ((offer: SessionLeaseAnswer["offer"]) => void) | undefined;
  maxContinues: number;
  continuesApplied: number;
  /** The tickets of the applied continues with their numbers. A repetition gets the same answer. */
  readonly appliedTickets: Map<string, number>;

  renewEveryMs: number;
  leaseSequence: number;
  /** Renewals in a row without an answer. */
  leaseFailures: number;
  /** Written once. */
  result: Extract<ServerMessage, { type: "ended" }> | undefined;
}

/** What the functions about sessions share. */
export interface PlayContext {
  readonly clock: Clock;
  readonly logger: Logger;
  readonly random: () => number;
  readonly newId: () => string;
  /** 32 hexadecimal digits from a cryptographic source. */
  readonly newSeed: () => string;
  readonly workers: ReadonlyMap<string, GameWorker>;
  readonly sessions: Map<string, RunningSession>;
  readonly capacity: Capacity;
  readonly tickets: Tickets;
  readonly reports: Reports;
  readonly numbers: Numbers;
}

type NewSession = Pick<RunningSession, "key" | "mode" | "gameId" | "place" | "state">;

export function createSession(
  given: NewSession,
  rate: CommandRate,
  { sessions }: PlayContext,
): RunningSession {
  const session: RunningSession = {
    ...given,
    rate,
    connection: undefined,
    timers: new Map(),
    inbox: [],
    pending: undefined,
    pendingSince: 0,
    lastHandled: 0,
    view: undefined,
    serverSeq: 0,
    greeting: "new",
    lostAt: undefined,
    interruptionLeftMs: 0,
    endsAt: 0,
    isFinishing: false,
    defeat: undefined,
    offer: undefined,
    onOffer: undefined,
    maxContinues: 0,
    continuesApplied: 0,
    appliedTickets: new Map(),
    renewEveryMs: 0,
    leaseSequence: 0,
    leaseFailures: 0,
    result: undefined,
  };
  sessions.set(session.key, session);
  return session;
}

/** Starts a timer of the session. One of the same name is replaced. */
export function setTimer(
  session: RunningSession,
  { clock }: PlayContext,
  name: TimerName,
  delayMs: number,
  run: () => void,
): void {
  stopTimer(session, name);
  const cancel = clock.schedule(() => {
    session.timers.delete(name);
    run();
  }, delayMs);
  session.timers.set(name, cancel);
}

export function stopTimer(session: RunningSession, name: TimerName): void {
  session.timers.get(name)?.();
  session.timers.delete(name);
}

/** Removes everything that is left of a session. */
export function forgetSession(session: RunningSession, { sessions }: PlayContext): void {
  for (const cancel of session.timers.values()) cancel();
  session.timers.clear();
  session.place.release();
  // Under the same key, there may be a newer one.
  if (sessions.get(session.key) === session) sessions.delete(session.key);
}

export function tellWorker(
  session: RunningSession,
  { workers }: PlayContext,
  type: Exclude<ToWorker["type"], "alive?" | "create" | "command">,
): void {
  workers.get(session.gameId)?.send({ type, session: session.key });
}

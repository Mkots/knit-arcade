import { fork } from "node:child_process";
import { readFileSync } from "node:fs";

import type { Logger } from "pino";

import type { Clock } from "./clock.ts";
import { type FromWorker, fromWorkerSchema, type ToWorker } from "./worker-messages.ts";

export type WorkerFailure = "module_crash" | "module_unresponsive";

/** The worker of one game, as the rest of the server sees it. */
export interface GameWorker {
  readonly isReady: () => boolean;
  /** The version of the module, once it has been ready for the first time. */
  readonly version: () => string | undefined;
  /** Without a running worker, the message is lost. Its sessions have failed then. */
  readonly send: (message: ToWorker) => void;
  readonly stop: () => void;
}

export interface WorkerEvents {
  readonly onMessage: (message: FromWorker) => void;
  /** A process for the module starts, for the first time or again. */
  readonly onStart: () => void;
  /** Every session of the game is lost. */
  readonly onFailure: (reason: WorkerFailure) => void;
}

/** A process that runs a module. */
interface WorkerProcess {
  readonly send: (message: ToWorker) => void;
  /** Ends it, whatever its code does. */
  readonly kill: () => void;
  /** Undefined where the system does not say it. */
  readonly residentBytes: () => number | undefined;
}

interface ProcessEvents {
  readonly onMessage: (message: FromWorker) => void;
  /** Once, whether it ended by itself, was ended, or never started. */
  readonly onExit: () => void;
}

export type StartProcess = (gameId: string, events: ProcessEvents) => WorkerProcess;

interface SupervisorOptions extends WorkerEvents {
  readonly gameId: string;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly startProcess: StartProcess;
}

const QUESTION_INTERVAL_MS = 500;
/** Without an answer to this many questions in a row, 2 seconds have passed. */
const MAX_UNANSWERED = 4;
/** How many questions it may take until a worker has loaded its module, which are 10 seconds. */
const MAX_UNANSWERED_AT_START = 20;
const MAX_RESIDENT_BYTES = 128 * 1024 * 1024;
const PAUSES_MS = [1000, 2000, 4000, 8000, 16_000];
const LONGEST_PAUSE_MS = 30_000;
/** After this time without a failure, the pauses begin again. */
const STABLE_AFTER_MS = 60_000;

/** Keeps the worker of one game running, and ends it when it does not answer or takes too much memory. */
// [impl:game-server/fr-017#1]
export function superviseWorker(options: SupervisorOptions): GameWorker {
  const { gameId, clock, logger, startProcess, onMessage, onStart, onFailure } = options;
  let worker: WorkerProcess | undefined;
  let version: string | undefined;
  let isReady = false;
  let isStopped = false;
  let unanswered = 0;
  let failures = 0;
  let startedAt = 0;
  let failure: WorkerFailure = "module_crash";
  let cancel: (() => void) | undefined;

  function start(): void {
    isReady = false;
    unanswered = 0;
    failure = "module_crash";
    startedAt = clock.now();
    onStart();
    worker = startProcess(gameId, { onMessage: receive, onExit: recover });
    cancel = clock.schedule(check, QUESTION_INTERVAL_MS);
  }

  function receive(message: FromWorker): void {
    unanswered = 0;
    if (message.type === "alive") return;
    if (message.type === "ready") {
      isReady = true;
      version = message.version;
      logger.info({ gameId, version }, "worker ready");
    }
    onMessage(message);
  }

  /** Counts questions instead of time: if this process was late itself, the worker is not to blame. */
  function check(): void {
    const isSilent = unanswered >= (isReady ? MAX_UNANSWERED : MAX_UNANSWERED_AT_START);
    if (isSilent || (worker?.residentBytes() ?? 0) > MAX_RESIDENT_BYTES) {
      failure = isSilent ? "module_unresponsive" : "module_crash";
      worker?.kill();
      return;
    }
    unanswered += 1;
    worker?.send({ type: "alive?" });
    cancel = clock.schedule(check, QUESTION_INTERVAL_MS);
  }

  function recover(): void {
    cancel?.();
    worker = undefined;
    isReady = false;
    if (isStopped) return;
    if (clock.now() - startedAt >= STABLE_AFTER_MS) failures = 0;
    const pauseMs = PAUSES_MS[failures] ?? LONGEST_PAUSE_MS;
    failures += 1;
    logger.error({ gameId, reason: failure, pauseMs }, "worker failed");
    cancel = clock.schedule(start, pauseMs);
    onFailure(failure);
  }

  start();
  return {
    isReady: () => isReady,
    version: () => version,
    send: (message) => worker?.send(message),
    stop: () => {
      isStopped = true;
      cancel?.();
      worker?.kill();
    },
  };
}

/**
 * Starts workers as processes of their own, because a thread can ignore its limit of memory and its end. A worker gets
 * nothing of the environment, so that the code of a game never sees a credential.
 */
export function createProcessStarter(entry: string): StartProcess {
  return (gameId, { onMessage, onExit }) => {
    const child = fork(entry, [gameId], {
      execArgv: ["--max-old-space-size=64"],
      env: pickEnvironment(["NODE_ENV", "TZ"]),
      stdio: ["ignore", "ignore", "inherit", "ipc"],
    });
    let hasEnded = false;
    const end = (): void => {
      if (!hasEnded) onExit();
      hasEnded = true;
    };
    child.on("message", (message) => {
      const { data } = fromWorkerSchema.safeParse(message);
      // Only a broken worker says something else, and its game must not stop the others.
      if (data === undefined) child.kill("SIGKILL");
      else onMessage(data);
    });
    child.on("exit", end);
    child.on("error", () => {
      child.kill("SIGKILL");
      // Without a process, there is no `exit`.
      if (child.pid === undefined) end();
    });
    return {
      send: (message) => {
        // A worker that has just ended is reported by `exit`.
        if (child.connected) child.send(message, () => undefined);
      },
      kill: () => void child.kill("SIGKILL"),
      residentBytes: () => readResidentBytes(child.pid),
    };
  };
}

function pickEnvironment(names: readonly string[]): Record<string, string> {
  const entries = names.map((name) => [name, process.env[name]] as const);
  return Object.fromEntries(
    entries.filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
}

const PAGE_BYTES = 4096;

/** Only Linux has this file, and there it is no real one, so reading it does not wait for a disk. */
function readResidentBytes(pid: number | undefined): number | undefined {
  try {
    const [, resident] = readFileSync(`/proc/${pid}/statm`, "utf8").split(" ");
    return resident === undefined ? undefined : Number(resident) * PAGE_BYTES;
  } catch {
    return undefined;
  }
}

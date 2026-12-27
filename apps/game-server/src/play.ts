import { randomBytes, randomUUID } from "node:crypto";

import type { TicketPublicKeys } from "@knit-arcade/game-tickets";
import type { Logger } from "pino";

import { openPage, type PlayPage } from "./admission.ts";
import { createCapacity } from "./capacity.ts";
import type { Clock } from "./clock.ts";
import { hasEnded } from "./ends.ts";
import { createNumbers } from "./numbers.ts";
import type { PlaySocket } from "./outbox.ts";
import { createReports, type Reports } from "./reports.ts";
import type { PlayContext, RunningSession } from "./running-session.ts";
import { handleNews, handleWorkerFailure } from "./session.ts";
import { endEverything } from "./shutdown.ts";
import type { GameWorker, WorkerEvents } from "./supervisor.ts";
import { createTickets } from "./tickets.ts";

interface PlayOptions {
  /** The identifiers of the games. */
  readonly games: readonly string[];
  readonly startWorker: (gameId: string, events: WorkerEvents) => GameWorker;
  readonly internalApiUrl: string;
  readonly credential: string;
  readonly ticketKeys: TicketPublicKeys;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly fetch: typeof fetch;
}

/** All games and sessions of this process, without HTTP and WebSockets. */
export interface Play {
  readonly open: (socket: PlaySocket, address: string) => PlayPage;
  /** Whether somebody can play something. */
  readonly isReady: () => boolean;
  /** Ends every session. It takes at most 8 seconds, also if the platform does not answer. */
  readonly stop: () => Promise<void>;
}

export function createPlay(options: PlayOptions): Play {
  const { clock, logger } = options;
  const random = Math.random;
  const workers = new Map<string, GameWorker>();
  const sessions = new Map<string, RunningSession>();
  let isStopping = false;
  const reports = createReports({
    baseUrl: options.internalApiUrl,
    credential: options.credential,
    instanceId: randomUUID(),
    fetch: options.fetch,
    clock,
    random,
    newId: randomUUID,
    logger,
  });
  const numbers = createNumbers({
    games: options.games,
    clock,
    logger,
    describe: (gameId) => describeSessions(gameId, sessions, reports),
  });
  const context: PlayContext = {
    clock,
    logger,
    random,
    newId: randomUUID,
    newSeed: () => randomBytes(16).toString("hex"),
    workers,
    sessions,
    capacity: createCapacity(),
    tickets: createTickets(options.ticketKeys, clock),
    reports,
    numbers,
  };

  for (const gameId of options.games) {
    const worker = options.startWorker(gameId, {
      onMessage: (message) => {
        const session = "session" in message ? sessions.get(message.session) : undefined;
        if (session !== undefined && "session" in message) handleNews(session, context, message);
      },
      onStart: () => numbers.of(gameId)?.countModuleStart(),
      onFailure: (reason) => handleWorkerFailure(gameId, context, reason),
    });
    workers.set(gameId, worker);
  }

  return {
    open: (socket, address) => {
      const page = openPage(socket, address, context);
      if (isStopping) page.close("shutdown");
      return page;
    },
    isReady: () => !isStopping && [...workers.values()].some((worker) => worker.isReady()),
    stop: () => {
      isStopping = true;
      numbers.stop();
      return endEverything(context);
    },
  };
}

/** The sessions that still run, and the ended ones whose report waits. */
function describeSessions(
  gameId: string,
  sessions: ReadonlyMap<string, RunningSession>,
  reports: Reports,
) {
  const own = [...sessions.values()].filter((session) => session.gameId === gameId);
  const open = own.filter((session) => !hasEnded(session));
  return {
    sessions: {
      paid: open.filter(({ mode }) => mode === "paid").length,
      demo: open.filter(({ mode }) => mode === "demo").length,
    },
    waitingReports: own.filter(({ key }) => reports.isWaiting(key)).length,
  };
}

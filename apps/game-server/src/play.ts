import { randomBytes, randomUUID } from "node:crypto";

import type { TicketPublicKeys } from "@knit-arcade/game-tickets";
import type { Logger } from "pino";

import { openPage, type PlayPage } from "./admission.ts";
import { createCapacity } from "./capacity.ts";
import type { Clock } from "./clock.ts";
import type { PlaySocket } from "./outbox.ts";
import { createReports } from "./reports.ts";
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
    reports: createReports({
      baseUrl: options.internalApiUrl,
      credential: options.credential,
      instanceId: randomUUID(),
      fetch: options.fetch,
      clock,
      random,
      newId: randomUUID,
      logger,
    }),
  };

  for (const gameId of options.games) {
    const worker = options.startWorker(gameId, {
      onMessage: (message) => {
        const session = "session" in message ? sessions.get(message.session) : undefined;
        if (session !== undefined && "session" in message) handleNews(session, context, message);
      },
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
      return endEverything(context);
    },
  };
}

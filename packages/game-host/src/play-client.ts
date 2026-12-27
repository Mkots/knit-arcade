import type { EventPayloads, MethodPayloads } from "@knit-arcade/game-protocol";
import type { Hello, ServerMessage } from "@knit-arcade/play-protocol";

import { countCommands } from "./command-numbers.ts";
import {
  type ConnectionEnd,
  connectToServer,
  type OpenSocket,
  type PlayMessage,
  type ServerConnection,
} from "./play-socket.ts";
import type { PaidSession, Tickets } from "./services.ts";

/** How long the page tries to begin a session whose start was not confirmed. */
const START_ATTEMPTS_MS = 60_000;
/** The pauses between the attempts to connect. The last one repeats. */
const PAUSES_MS = [0, 1000, 2000, 4000, 5000];
/** A state that says the same comes right after an `ack`. */
const STATE_AFTER_ACK_MS = 20;

type Welcome = Extract<ServerMessage, { type: "welcome" }>;
type Offer = NonNullable<Welcome["offer"]>;

/** Why no session began. */
export type StartFailure =
  /** The Game Server has no place, or the game starts again. Trying later helps. */
  | "server_full"
  | "demo_limit"
  | "game_unavailable"
  /** The Game Server did not answer. */
  | "unreachable"
  /** The start of a charged session was not confirmed for 60 seconds. */
  | "unconfirmed"
  /** This page is older or newer than the Game Server. */
  | "outdated";

interface PlayClientEvents {
  /** The session begins, or goes on after a loss. */
  readonly onWelcome: (welcome: Welcome) => void;
  readonly onState: (state: EventPayloads["play.state"]) => void;
  readonly onHandled: (handled: EventPayloads["play.command_handled"]) => void;
  /** The connection is lost, and a return is possible for this time. */
  readonly onLost: (remainingMs: number) => void;
  readonly onOffered: (offer: Offer) => void;
  readonly onContinued: () => void;
  /** The last event, like the three after it. */
  readonly onEnded: (result: EventPayloads["play.ended"]) => void;
  readonly onReplaced: () => void;
  readonly onNotStarted: (reason: StartFailure) => void;
}

interface PlayClientOptions {
  readonly gameId: string;
  /** The version of the game client. */
  readonly clientVersion: string;
  readonly openSocket: OpenSocket;
  /** Only for a paid session: its first tickets, and where the next ones come from. */
  readonly paid?: { readonly tickets: Tickets; readonly renew: PaidSession["renew"] };
  readonly now: () => number;
  readonly events: PlayClientEvents;
}

/** One session on the Game Server, over as many connections as it needs. */
export interface PlayClient {
  readonly command: (command: MethodPayloads["play.command"]) => void;
  /** Ends the session, at once or after the next return. */
  readonly exit: () => void;
  /** Lets the game go on with a continue that was paid. Without a connection, the next one brings its own ticket. */
  readonly goOn: (ticket: string) => void;
  /** The game was loaded again and counts its commands from the beginning. */
  readonly restartNumbers: () => void;
  readonly lastSeq: () => number;
  readonly close: () => void;
}

const FAILED = { outcome: "failed", score: null, performance: null } as const;

/** Ends of a connection after which the session does not exist any more. */
const FINAL = new Set<ConnectionEnd>([
  "ended",
  "failed",
  "shutdown",
  "unknown_session",
  "session_closed",
]);

const TICKET_REFUSED = new Set<ConnectionEnd>(["ticket_invalid", "ticket_expired", "ticket_used"]);

const START_FAILURES: Partial<Record<ConnectionEnd, StartFailure>> = {
  server_full: "server_full",
  demo_limit: "demo_limit",
  game_unavailable: "game_unavailable",
  version_mismatch: "outdated",
  unknown_game: "outdated",
  // A mistake of this page, which a newer one may not make.
  hello_timeout: "outdated",
  invalid_message: "outdated",
  message_too_large: "outdated",
};

// [impl:game-integration/fr-005#1]
export function startPlayClient(options: PlayClientOptions): PlayClient {
  const { paid, events } = options;
  const numbers = countCommands();
  let state: "starting" | "playing" | "lost" | "over" = "starting";
  let connection: ServerConnection | undefined;
  let interruptionLeftMs = 0;
  let isLeaving = false;
  let hasNewTicket = false;
  /** Set while the page tries to connect again. */
  let attempts: { count: number; readonly until: number } | undefined;
  let nextAttempt: ReturnType<typeof setTimeout> | undefined;
  let lateHandled: ReturnType<typeof setTimeout> | undefined;

  const finish = (tell: () => void): void => {
    state = "over";
    clearTimeout(nextAttempt);
    clearTimeout(lateHandled);
    connection?.close();
    tell();
  };

  const connect = (tickets?: Tickets): void => {
    connection?.close();
    connection = connectToServer({
      openSocket: options.openSocket,
      hello: greet(options, tickets),
      onMessage: (message) => receive(message, tickets),
      onEnd: handleEnd,
    });
  };

  const receive = (message: PlayMessage, tickets: Tickets | undefined): void => {
    switch (message.type) {
      case "welcome":
        return handleWelcome(message, tickets);
      case "state":
        numbers.handle(message.ack);
        return showState(message.view);
      case "resync":
        numbers.goOnAfter(message.ack);
        return showState(message.view);
      case "ack":
        numbers.handle(message.seq);
        // A state that follows at once says the same.
        clearTimeout(lateHandled);
        lateHandled = setTimeout(() => showHandled(null), STATE_AFTER_ACK_MS);
        return;
      case "rejected":
        numbers.handle(message.seq);
        return showHandled(message.reason);
      case "continue_offered":
        return events.onOffered(message);
      case "continued":
        return events.onContinued();
      case "ended": {
        const { outcome, score, performance } = message;
        return finish(() => events.onEnded({ outcome, score, performance }));
      }
      case "error":
        // Only a continue can fail like this. The time of its offer then decides.
        return;
    }
  };

  const showState = (view: Welcome["view"]): void => {
    clearTimeout(lateHandled);
    events.onState({ lastSeq: numbers.lastSeq(), view });
  };
  const showHandled = (refused: string | null): void => {
    clearTimeout(lateHandled);
    events.onHandled({ lastSeq: numbers.lastSeq(), refused });
  };

  const handleWelcome = (welcome: Welcome, tickets: Tickets | undefined): void => {
    state = "playing";
    attempts = undefined;
    clearTimeout(nextAttempt);
    ({ interruptionLeftMs } = welcome);
    numbers.goOnAfter(welcome.ack);
    events.onWelcome(welcome);
    if (isLeaving) {
      connection?.send({ type: "exit" });
      return;
    }
    const ticket = tickets?.continueTicket ?? null;
    if (welcome.phase === "awaiting_continue" && ticket !== null) {
      connection?.send({ type: "continue", ticket });
    }
  };

  const handleEnd = (reason: ConnectionEnd): void => {
    if (reason === "replaced") return finish(events.onReplaced);
    if (state === "starting") return handleFailedStart(reason);
    if (FINAL.has(reason) || paid === undefined) return finish(() => events.onEnded(FAILED));
    if (state === "playing") {
      state = "lost";
      clearTimeout(lateHandled);
      attempts = { count: 0, until: options.now() + interruptionLeftMs };
      events.onLost(interruptionLeftMs);
    }
    tryAgain();
  };

  const handleFailedStart = (reason: ConnectionEnd): void => {
    const failure = START_FAILURES[reason];
    if (failure !== undefined) return finish(() => events.onNotStarted(failure));
    if (paid === undefined) return finish(() => events.onNotStarted("unreachable"));
    if (FINAL.has(reason)) return finish(() => events.onEnded(FAILED));
    if (TICKET_REFUSED.has(reason)) {
      if (hasNewTicket) return finish(() => events.onNotStarted("unconfirmed"));
      hasNewTicket = true;
    }
    attempts ??= { count: 0, until: options.now() + START_ATTEMPTS_MS };
    tryAgain();
  };

  /** Connects with new tickets after the next pause, as long as there is time. */
  const tryAgain = (): void => {
    if (attempts === undefined || paid === undefined) return;
    const pause = PAUSES_MS[Math.min(attempts.count, PAUSES_MS.length - 1)] ?? 0;
    attempts.count += 1;
    const left = attempts.until - options.now();
    clearTimeout(nextAttempt);
    if (pause >= left) {
      nextAttempt = setTimeout(giveUp, left);
      return;
    }
    nextAttempt = setTimeout(() => void renew(paid.renew, attempts?.until ?? 0), pause);
  };

  const renew = async (ask: PaidSession["renew"], until: number): Promise<void> => {
    // An attempt that hangs does not get more time than there is.
    nextAttempt = setTimeout(giveUp, until - options.now());
    const answer = await ask();
    if (state !== "starting" && state !== "lost") return;
    if (attempts === undefined) return;
    if (answer.status === "ended") return finish(() => events.onEnded(FAILED));
    if (answer.status === "unavailable") return tryAgain();
    connect(answer);
  };

  const giveUp = (): void => {
    if (state === "starting") finish(() => events.onNotStarted("unconfirmed"));
    if (state === "lost") finish(() => events.onEnded(FAILED));
  };

  connect(paid?.tickets);

  return {
    command: (command) => {
      const seq = numbers.add(command);
      connection?.send({ type: "command", seq, body: command.command });
    },
    exit: () => {
      isLeaving = true;
      if (state === "playing") connection?.send({ type: "exit" });
    },
    goOn: (ticket) => {
      if (state === "playing") connection?.send({ type: "continue", ticket });
    },
    restartNumbers: numbers.restart,
    lastSeq: numbers.lastSeq,
    close: () => finish(() => undefined),
  };
}

function greet({ gameId, clientVersion }: PlayClientOptions, tickets: Tickets | undefined): Hello {
  const game = { type: "hello", gameId, clientVersion } as const;
  if (tickets === undefined) return { ...game, mode: "demo" };
  return { ...game, mode: "paid", ticket: tickets.ticket };
}

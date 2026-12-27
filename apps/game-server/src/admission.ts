import {
  byteLength,
  type ByeReason,
  type ClientMessage,
  clientMessageSchema,
  type Hello,
  HELLO_TIMEOUT_MS,
  MAX_CLIENT_MESSAGE_BYTES,
} from "@knit-arcade/play-protocol";

import { startDemo } from "./demo.ts";
import { handleLoss, watchSilence } from "./interruptions.ts";
import { createCommandRate } from "./message-limits.ts";
import { createOutbox, type PlayConnection, type PlaySocket } from "./outbox.ts";
import { resumeSession } from "./resume.ts";
import { createSession, type PlayContext, type RunningSession } from "./running-session.ts";
import { handleClientMessage } from "./session.ts";
import { attemptStart } from "./start.ts";
import type { GameWorker } from "./supervisor.ts";
import { isTicketFor, readMajor } from "./tickets.ts";

/** What the server calls for an open WebSocket. */
export interface PlayPage {
  /** `undefined` stands for a message that is no text. */
  readonly handleMessage: (text: string | undefined) => void;
  readonly handleClose: () => void;
  readonly close: (reason: ByeReason) => void;
}

/** Only pages of the platform may connect. A request without an origin does not come from a page. */
export function isOriginAllowed(origin: string | undefined, allowed: readonly string[]): boolean {
  return origin !== undefined && allowed.includes(origin);
}

/** Takes a new connection. Its first message decides which session it belongs to. */
// [impl:game-server/fr-004#1]
export function openPage(socket: PlaySocket, address: string, context: PlayContext): PlayPage {
  const { clock } = context;
  const connection = createOutbox(socket);
  let session: RunningSession | undefined;
  let hasGreeted = false;
  let isOver = false;

  const stopWaiting = clock.schedule(() => close("hello_timeout"), HELLO_TIMEOUT_MS);
  const silence = watchSilence(clock, () => {
    // Nobody is there to read a reason.
    socket.terminate();
    handleClose();
  });

  function handleClose(): void {
    if (isOver) return;
    isOver = true;
    stopWaiting();
    silence.stop();
    if (session !== undefined) handleLoss(session, context, connection);
  }

  function close(reason: ByeReason): void {
    if (!isOver) connection.close(reason);
    handleClose();
  }

  function handle(message: ClientMessage, bytes: number): void {
    if (message.type === "ping") return connection.send({ type: "pong" });
    if ((message.type === "hello") === hasGreeted) return close("invalid_message");
    if (message.type === "hello") {
      hasGreeted = true;
      stopWaiting();
      const admitted = admit(message, address, context, connection);
      if (typeof admitted !== "string") session = admitted;
      else {
        context.numbers.of(message.gameId)?.countRefusal(admitted);
        close(admitted);
      }
      return;
    }
    // Another page may have taken its place.
    if (session?.connection === connection) handleClientMessage(session, context, message, bytes);
  }

  return {
    handleMessage: (text) => {
      if (isOver) return;
      silence.heard();
      const bytes = byteLength(text ?? "");
      if (bytes > MAX_CLIENT_MESSAGE_BYTES) return close("message_too_large");
      const message = clientMessageSchema.safeParse(parseJson(text));
      if (message.success) handle(message.data, bytes);
      else close("invalid_message");
    },
    handleClose,
    close,
  };
}

function parseJson(text = ""): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Returns the session of the page, or the reason why it gets none. */
function admit(
  hello: Hello,
  address: string,
  context: PlayContext,
  connection: PlayConnection,
): RunningSession | ByeReason {
  const worker = context.workers.get(hello.gameId);
  if (worker === undefined) return "unknown_game";
  const version = worker.version();
  // The module was never ready, so its version is not known.
  if (version === undefined) return "game_unavailable";
  if (readMajor(hello.clientVersion) !== readMajor(version)) return "version_mismatch";
  return hello.mode === "demo"
    ? admitDemo(hello.gameId, worker, address, context, connection)
    : admitPaid(hello, worker, context, connection);
}

function admitDemo(
  gameId: string,
  worker: GameWorker,
  address: string,
  context: PlayContext,
  connection: PlayConnection,
): RunningSession | ByeReason {
  const place = context.capacity.take("demo", address);
  if (typeof place === "string") return place;
  if (worker.isReady()) return startDemo(gameId, place, context, connection);
  place.release();
  return "game_unavailable";
}

function admitPaid(
  { gameId, ticket }: Extract<Hello, { mode: "paid" }>,
  worker: GameWorker,
  context: PlayContext,
  connection: PlayConnection,
): RunningSession | ByeReason {
  const use = context.tickets.use(ticket);
  if (use.status !== "accepted") return `ticket_${use.status}`;
  const { sid: key, purpose } = use.claims;
  const isFitting = isTicketFor(use.claims, gameId, worker.version());
  if (!isFitting || purpose === "continue") return "ticket_invalid";

  const known = context.sessions.get(key);
  if (known !== undefined) return admitAgain(known, context, connection);
  // Only this server could have had the game, for example before it started again.
  if (purpose === "resume") return "unknown_session";

  const place = context.capacity.take("paid", "");
  if (typeof place === "string") return place;
  if (!worker.isReady()) {
    place.release();
    return "game_unavailable";
  }
  const session = createSession(
    { key, mode: "paid", gameId, place, state: "starting" },
    createCommandRate(),
    context,
  );
  attemptStart(session, context, connection);
  return session;
}

/** The purpose makes no difference here: the platform may not know yet what this server knows, and the other way round. */
function admitAgain(
  session: RunningSession,
  context: PlayContext,
  connection: PlayConnection,
): RunningSession {
  if (session.state === "starting") attemptStart(session, context, connection);
  else resumeSession(session, context, connection);
  return session;
}

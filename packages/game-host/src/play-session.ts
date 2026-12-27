import type { EventName, EventPayloads, MethodPayloads } from "@knit-arcade/game-protocol";
import type { ServerMessage } from "@knit-arcade/play-protocol";

import { createDemoStorage } from "./demo-storage.ts";
import { type PlayClient, type StartFailure, startPlayClient } from "./play-client.ts";
import type { OpenSocket } from "./play-socket.ts";
import {
  type ConfirmPurchase,
  createPurchases,
  type Occasion,
  type PurchaseKind,
  type Purchases,
} from "./purchases.ts";
import {
  type Answer,
  type GameFunctions,
  type ListProgress,
  type PaidSession,
  refuse,
  type SavedGames,
  succeed,
} from "./services.ts";

/** How long a connected game may take until it is ready. */
const READY_TIMEOUT_MS = 60_000;

export type GameResult = EventPayloads["play.ended"];

/** What happens in the frame, for the visitor. */
export type PlayState =
  /** The game loads. Nothing is charged yet. */
  | { readonly status: "preparing" }
  | { readonly status: "starting" }
  | { readonly status: "active" }
  /** The connection is lost. */
  | { readonly status: "paused" }
  /** The visitor decides about a continue. */
  | { readonly status: "offered" }
  /** Without numbers if this session had ended before. */
  | { readonly status: "ended"; readonly result: GameResult | undefined }
  /** No session began. `reason` is the code of the platform or that of the connection. */
  | { readonly status: "idle"; readonly reason: string; readonly canRetry: boolean }
  /** The frame has to go. */
  | { readonly status: "closed"; readonly reason: "not_ready" | "replaced" };

export interface PlaySessionOptions {
  readonly gameId: string;
  readonly openSocket: OpenSocket;
  /** Without it, the frame only plays demos. It never changes while the frame is open. */
  readonly paid?: PaidSession;
  /** Asks the player about a purchase. Without it, a paid frame offers none. */
  readonly confirmPurchase?: ConfirmPurchase;
  /** For a paid session. A demo keeps its document in the page. */
  readonly savedGames?: SavedGames;
  /** For a paid session. The lists of a demo are empty. */
  readonly listProgress?: ListProgress;
  readonly onPlayChange: (state: PlayState) => void;
}

interface Channel {
  readonly sendEvent: <E extends EventName>(name: E, payload: EventPayloads[E]) => void;
  readonly now: () => number;
}

export interface PlaySession {
  readonly functions: GameFunctions;
  /** A document of the game is connected. The one before it is gone. */
  readonly handleConnected: () => void;
  /** Tries again after a session did not begin, or starts another demo. */
  readonly start: () => void;
  /** Ends the session on the Game Server. False if there is none. */
  readonly exit: () => boolean;
  /** The frame is closed. */
  readonly close: () => void;
}

type Welcome = Extract<ServerMessage, { type: "welcome" }>;

/** What a game has to know again after a reload. */
interface Running {
  view: Welcome["view"];
  readonly endsAt: number;
  pauseEndsAt?: number;
  offer?: { readonly endsAt: number; readonly continuesLeft: number };
}

/** The game sessions of one frame. It joins the game with the Game Server, and never understands commands or views. */
// [impl:game-integration/fr-007#1]
// [impl:game-integration/fr-008#1]
// [impl:game-integration/fr-003#1]
export function createPlaySession(options: PlaySessionOptions, channel: Channel): PlaySession {
  const { paid, confirmPurchase } = options;
  const { now } = channel;
  const mode = paid === undefined ? "demo" : "paid";
  let state: PlayState = { status: "preparing" };
  let client: PlayClient | undefined;
  let running: Running | undefined;
  let clientVersion: string | undefined;
  /** False from a reload until the game is ready again. It gets nothing in between. */
  let isListening = false;
  /** The stake is charged and no game has begun, so it can be given back. */
  let isCancellable = false;
  let isClosed = false;
  /** Counts the sessions of this frame, so that a refused purchase belongs to one of them. */
  let sessionNumber = 0;
  let readyTimer: ReturnType<typeof setTimeout> | undefined;

  const change = (next: PlayState): void => {
    if (isClosed) return;
    state = next;
    options.onPlayChange(next);
  };
  const tell = <E extends EventName>(name: E, payload: EventPayloads[E]): void => {
    if (isListening) channel.sendEvent(name, payload);
  };
  const is = (...statuses: readonly PlayState["status"][]): boolean =>
    statuses.includes(state.status);

  const close = (): void => {
    isClosed = true;
    purchases?.dismiss();
    clearTimeout(readyTimer);
    client?.close();
    if (isCancellable) void paid?.cancel();
    isCancellable = false;
  };
  const closeWith = (reason: "not_ready" | "replaced"): void => {
    change({ status: "closed", reason });
    close();
  };

  const finish = (result: GameResult | undefined): void => {
    // A question about a continue has lost its offer.
    purchases?.dismiss();
    running = undefined;
    isCancellable = false;
    if (result !== undefined) tell("play.ended", result);
    change({ status: "ended", result });
  };

  const start = (): void => {
    if (clientVersion === undefined || !is("preparing", "idle", "ended")) return;
    if (is("idle", "ended") && !canStartAgain(state, mode)) return;
    change({ status: "starting" });
    if (paid === undefined) play(clientVersion);
    else void beginPaid(paid, clientVersion);
  };

  /** Asks again for a session that is charged already, and otherwise charges it. */
  const beginPaid = async (session: PaidSession, version: string): Promise<void> => {
    const answer = isCancellable ? await session.renew() : await session.begin();
    if (answer.status === "open") isCancellable = true;
    if (isClosed) return close();
    switch (answer.status) {
      case "open":
        return play(version, { tickets: answer, renew: session.renew });
      case "ended":
        return finish(undefined);
      case "refused":
        return change({ status: "idle", reason: answer.reason, canRetry: true });
      case "unavailable":
        return change({ status: "idle", reason: "unreachable", canRetry: true });
    }
  };

  const play = (version: string, tickets?: Parameters<typeof startPlayClient>[0]["paid"]): void => {
    sessionNumber += 1;
    client = startPlayClient({
      gameId: options.gameId,
      clientVersion: version,
      openSocket: options.openSocket,
      ...(tickets === undefined ? {} : { paid: tickets }),
      now,
      events: {
        onWelcome: welcome,
        onState: ({ lastSeq, view }) => {
          if (running !== undefined) running.view = view;
          tell("play.state", { lastSeq, view });
        },
        onHandled: (handled) => tell("play.command_handled", handled),
        onLost: (remainingMs) => {
          if (running !== undefined) running.pauseEndsAt = now() + remainingMs;
          change({ status: "paused" });
          tell("play.paused", { reason: "connection", remainingMs });
        },
        onOffered: offer,
        onContinued: () => {
          if (running !== undefined) delete running.offer;
          change({ status: "active" });
        },
        onEnded: finish,
        onReplaced: () => closeWith("replaced"),
        onNotStarted: (reason) => void handleFailedStart(reason),
      },
    });
  };

  const welcome = ({ resumed, view, sessionLeftMs, offer: open }: Welcome): void => {
    const isReturn = running !== undefined;
    isCancellable = false;
    running = { view, endsAt: now() + sessionLeftMs };
    change({ status: "active" });
    if (isReturn) tell("play.resumed", {});
    else tell("play.started", { mode, resumed, remainingMs: sessionLeftMs });
    tell("play.state", { lastSeq: client?.lastSeq() ?? 0, view });
    if (open !== undefined) offer(open);
  };

  const offer = (open: NonNullable<Welcome["offer"]>): void => {
    const { expiresInMs, continuesLeft } = open;
    if (running !== undefined) running.offer = { endsAt: now() + expiresInMs, continuesLeft };
    change({ status: "offered" });
    tell("play.continue_offered", { remainingMs: expiresInMs, continuesLeft });
  };

  const handleFailedStart = async (reason: StartFailure): Promise<void> => {
    const isTemporary = reason !== "outdated" && reason !== "unconfirmed";
    if (paid !== undefined && !isTemporary) {
      isCancellable = false;
      // The platform had accepted the start. It decides how the session ends, and gives the stake back.
      if ((await paid.cancel()) !== "cancelled") return finish(FAILED);
    }
    change({ status: "idle", reason, canRetry: isTemporary });
  };

  const findOccasion = (kind: PurchaseKind): Occasion | undefined => {
    const id = `${sessionNumber} ${kind}`;
    if (kind === "extra_attempt") return is("ended") ? { id } : undefined;
    const open = running?.offer;
    if (open === undefined || !is("offered") || open.endsAt <= now()) return undefined;
    return { id: `${id} ${open.continuesLeft}`, endsAt: open.endsAt };
  };

  const handleBought = (session: PaidSession, kind: PurchaseKind, ticket: string | null): void => {
    if (kind === "continue") {
      if (ticket !== null) client?.goOn(ticket);
      return;
    }
    isCancellable = true;
    // The visitor left while the new session was paid.
    if (isClosed || clientVersion === undefined) return close();
    if (ticket === null) return finish(undefined);
    change({ status: "starting" });
    play(clientVersion, { tickets: { ticket, continueTicket: null }, renew: session.renew });
  };

  const purchases: Purchases | undefined =
    paid === undefined || confirmPurchase === undefined
      ? undefined
      : createPurchases({
          quote: paid.quote,
          confirm: confirmPurchase,
          now,
          findOccasion,
          onBought: (kind, ticket) => handleBought(paid, kind, ticket),
        });

  const timeUntil = (instant: number): number => Math.max(0, Math.round(instant - now()));

  /** Tells a game that was loaded again where the session stands. */
  const repeat = ({ view, endsAt, pauseEndsAt, offer: open }: Running): void => {
    tell("play.started", { mode, resumed: true, remainingMs: timeUntil(endsAt) });
    tell("play.state", { lastSeq: client?.lastSeq() ?? 0, view });
    if (is("paused")) {
      tell("play.paused", { reason: "connection", remainingMs: timeUntil(pauseEndsAt ?? now()) });
    } else if (open !== undefined) {
      const { continuesLeft } = open;
      tell("play.continue_offered", { remainingMs: timeUntil(open.endsAt), continuesLeft });
    }
  };

  const handleReady = ({
    clientVersion: version,
  }: MethodPayloads["play.ready"]): Answer<Record<string, never>> => {
    clearTimeout(readyTimer);
    clientVersion = version;
    // The answer goes first, and then the events.
    queueMicrotask(() => {
      isListening = true;
      if (running !== undefined) repeat(running);
      else if (is("preparing") || (is("ended") && mode === "demo")) start();
    });
    return succeed({});
  };

  const exit = (): boolean => {
    const canExit = is("active", "paused", "offered");
    if (canExit) client?.exit();
    return canExit;
  };

  return {
    functions: {
      isPlaying: () => is("active"),
      methods: {
        ...(mode === "demo" ? createDemoFunctions(now) : createPlayerFunctions(options)),
        ...(purchases === undefined
          ? {}
          : { "purchase.request": async ({ kind }) => succeed(await purchases.request(kind)) }),
        "play.ready": handleReady,
        "play.command": (command) => {
          client?.command(command);
          return succeed({});
        },
        "play.exit": () =>
          exit() ? succeed({}) : refuse("not_playing", "There is no game session"),
      },
    },
    handleConnected: () => {
      isListening = false;
      // Nobody waits for the answer any more.
      purchases?.dismiss();
      client?.restartNumbers();
      if (is("preparing") && clientVersion === undefined) {
        // [impl:game-integration/fr-004#1]
        readyTimer ??= setTimeout(() => closeWith("not_ready"), READY_TIMEOUT_MS);
      }
    },
    start,
    exit,
    close,
  };
}

const FAILED: GameResult = { outcome: "failed", score: null, performance: null };

function canStartAgain(state: PlayState, mode: "demo" | "paid"): boolean {
  return state.status === "idle" ? state.canRetry : mode === "demo";
}

/** What the platform keeps for a player. The game cannot say for which game it asks. */
// [impl:game-integration/fr-015#1]
function createPlayerFunctions({
  gameId,
  savedGames,
  listProgress,
}: PlaySessionOptions): GameFunctions["methods"] {
  return {
    ...(savedGames !== undefined && {
      "storage.load": () => savedGames.load(gameId),
      "storage.save": (save) => savedGames.save(gameId, save),
    }),
    ...(listProgress !== undefined && { "progress.list": () => listProgress() }),
  };
}

/** What a demo has instead of the platform. */
// [impl:game-integration/fr-018#1]
function createDemoFunctions(now: () => number): GameFunctions["methods"] {
  return {
    ...createDemoStorage(now),
    "progress.list": () => succeed({ quests: [], achievements: [] }),
    "purchase.request": () => succeed({ status: "declined", reason: "sign_in_required" }),
  };
}

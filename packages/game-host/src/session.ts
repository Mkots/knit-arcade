import {
  type Capability,
  type EventName,
  type EventPayloads,
  type GameManifest,
  HOST_ORIGIN_PARAMETER,
  type SessionEndReason,
} from "@knit-arcade/game-protocol";

import {
  connectGame,
  connectPlayableGame,
  type GameConnectionOptions,
  type PlatformConnection,
} from "./connection.ts";
import type { PlaySession, PlaySessionOptions } from "./play-session.ts";
import type { GameFunctions } from "./services.ts";

export type GameFailure =
  | "untrusted_origin"
  | "platform_origin"
  | "timeout"
  | "unsupported_version";

export type GameSessionState =
  | { readonly status: "loading" }
  | {
      readonly status: "connected";
      readonly version: number;
      readonly capabilities: readonly Capability[];
    }
  | { readonly status: "closed" }
  | { readonly status: "failed"; readonly reason: GameFailure };

export interface OpenGameOptions {
  readonly manifest: GameManifest;
  /** The origins that an operator allows, independent of any manifest. */
  readonly trustedOrigins: readonly string[];
  /** The element that gets the frame. */
  readonly container: HTMLElement;
  /** What the methods of the game do, if it plays no sessions. */
  readonly functions?: GameFunctions;
  /** Lets a game with the capability `play` play sessions on the Game Server. */
  readonly play?: Omit<PlaySessionOptions, "gameId">;
  readonly onStateChange: (state: GameSessionState) => void;
  readonly handshakeTimeoutMs?: number;
}

export interface GameSession {
  /** Tells the game something, if it has the capability for it. After the end this does nothing. */
  send<E extends EventName>(event: E, payload: EventPayloads[E]): void;
  /** Tries again after a session did not begin, or starts another demo. */
  start(): void;
  /** Leaves the game session, so that its present score counts, and then closes the game. */
  leave(): Promise<void>;
  /**
   * Ends the session. Calling it again does nothing.
   * Resolves when the frame is gone. Keep its container until then, so that the game learns about the end.
   */
  close(): Promise<void>;
}

const NO_SESSION: GameSession = {
  send: () => undefined,
  start: () => undefined,
  leave: () => Promise.resolve(),
  close: () => Promise.resolve(),
};

const DEFAULT_HANDSHAKE_TIMEOUT_MS = 10_000;

/** A removed frame gets no messages, so the game has this time to receive the last one. */
const FAREWELL_MS = 250;

/** How long the page waits for the result of a session that the visitor leaves. */
const LEAVE_TIMEOUT_MS = 3000;

/** What a game cannot use. The browser refuses the rest, because the sandbox does not allow it. */
const DENIED = [
  "camera",
  "microphone",
  "geolocation",
  "clipboard-read",
  "clipboard-write",
  "payment",
];

/** Shows a game in a frame, and connects it. */
export function openGame(options: OpenGameOptions): GameSession {
  const { manifest, container, onStateChange } = options;
  const entry = new URL(manifest.entryUrl);
  const refusal = findRefusal(entry.origin, options.trustedOrigins);
  if (refusal !== undefined) {
    onStateChange({ status: "failed", reason: refusal });
    return NO_SESSION;
  }

  const frame = createFrame(entry, manifest.title);
  const removed = Promise.withResolvers<void>();
  let connection: PlatformConnection | undefined;
  let session: PlaySession | undefined;
  /** Set while the visitor leaves and waits for the result. */
  let onLeft: (() => void) | undefined;

  // [impl:engineering-foundation/fr-018#1]
  const end = (state: GameSessionState, reason: SessionEndReason): void => {
    if (connection === undefined) return;
    clearTimeout(handshakeTimer);
    session?.close();
    onLeft?.();
    connection.sendEnded(reason);
    connection.dispose();
    connection = undefined;
    // Whoever puts the focus somewhere else needs to know where it was before.
    onStateChange(state);
    frame.hidden = true;
    setTimeout(() => {
      frame.remove();
      removed.resolve();
    }, FAREWELL_MS);
  };

  const handshakeTimer = setTimeout(() => {
    end({ status: "failed", reason: "timeout" }, "failed");
  }, options.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS);

  const connectionOptions: GameConnectionOptions = {
    manifest,
    sessionId: crypto.randomUUID(),
    gameOrigin: entry.origin,
    platformWindow: window,
    gameWindow: () => frame.contentWindow,
    onConnected: ({ version, capabilities }) => {
      clearTimeout(handshakeTimer);
      onStateChange({ status: "connected", version, capabilities });
    },
    onUnsupported: () => {
      // Runs after the refusal was sent, so that the game learns the reason.
      queueMicrotask(() => end({ status: "failed", reason: "unsupported_version" }, "failed"));
    },
  };
  const { play } = options;
  if (play === undefined) {
    const { functions = { methods: {} } } = options;
    connection = connectGame({ ...connectionOptions, functions });
  } else {
    ({ connection, session } = connectPlayableGame(connectionOptions, {
      ...play,
      gameId: manifest.id,
      onPlayChange: (state) => {
        play.onPlayChange(state);
        if (state.status === "ended") onLeft?.();
        if (state.status === "closed") end({ status: "closed" }, "closed");
      },
    }));
  }

  onStateChange({ status: "loading" });
  container.append(frame);

  const close = (): Promise<void> => {
    end({ status: "closed" }, "closed");
    return removed.promise;
  };
  return {
    send: (event, payload) => connection?.sendEvent(event, payload),
    start: () => session?.start(),
    leave: async () => {
      if (session?.exit() === true) {
        await new Promise<void>((resolve) => {
          onLeft = resolve;
          setTimeout(resolve, LEAVE_TIMEOUT_MS);
        });
      }
      return close();
    },
    close,
  };
}

function findRefusal(
  gameOrigin: string,
  trustedOrigins: readonly string[],
): GameFailure | undefined {
  if (gameOrigin === window.location.origin) return "platform_origin";
  return trustedOrigins.includes(gameOrigin) ? undefined : "untrusted_origin";
}

// [impl:game-integration/fr-001#1]
function createFrame(entry: URL, title: string): HTMLIFrameElement {
  const address = new URL(entry);
  address.searchParams.set(HOST_ORIGIN_PARAMETER, window.location.origin);
  const frame = document.createElement("iframe");
  frame.title = title;
  // The game keeps its own origin, which is never the origin of the platform.
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
  frame.allow = DENIED.map((feature) => `${feature} 'none'`).join("; ");
  frame.referrerPolicy = "no-referrer";
  frame.src = address.href;
  return frame;
}

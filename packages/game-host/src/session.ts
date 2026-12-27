import {
  type Capability,
  type EventName,
  type EventPayloads,
  type GameManifest,
  HOST_ORIGIN_PARAMETER,
  type SessionEndReason,
} from "@knit-arcade/game-protocol";

import { connectGame, type PlatformConnection } from "./connection.ts";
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
  /** What the methods of the game do. */
  readonly functions?: GameFunctions;
  readonly onStateChange: (state: GameSessionState) => void;
  readonly handshakeTimeoutMs?: number;
}

export interface GameSession {
  /** Tells the game something, if it has the capability for it. After the end this does nothing. */
  send<E extends EventName>(event: E, payload: EventPayloads[E]): void;
  /**
   * Ends the session. Calling it again does nothing.
   * Resolves when the frame is gone. Keep its container until then, so that the game learns about the end.
   */
  close(): Promise<void>;
}

const DEFAULT_HANDSHAKE_TIMEOUT_MS = 10_000;

/** A removed frame gets no messages, so the game has this time to receive the last one. */
const FAREWELL_MS = 250;

/** Shows a game in a frame, and connects it. */
export function openGame(options: OpenGameOptions): GameSession {
  const { manifest, container, onStateChange } = options;
  const entry = new URL(manifest.entryUrl);
  const refusal = findRefusal(entry.origin, options.trustedOrigins);
  if (refusal !== undefined) {
    onStateChange({ status: "failed", reason: refusal });
    return { send: () => undefined, close: () => Promise.resolve() };
  }

  const frame = createFrame(entry, manifest.title);
  const removed = Promise.withResolvers<void>();
  let connection: PlatformConnection | undefined;

  // [impl:engineering-foundation/fr-018#1]
  const end = (state: GameSessionState, reason: SessionEndReason): void => {
    if (connection === undefined) return;
    clearTimeout(handshakeTimer);
    connection.sendEnded(reason);
    connection.dispose();
    connection = undefined;
    frame.hidden = true;
    setTimeout(() => {
      frame.remove();
      removed.resolve();
    }, FAREWELL_MS);
    onStateChange(state);
  };

  const handshakeTimer = setTimeout(() => {
    end({ status: "failed", reason: "timeout" }, "failed");
  }, options.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS);

  connection = connectGame({
    manifest,
    sessionId: crypto.randomUUID(),
    gameOrigin: entry.origin,
    platformWindow: window,
    gameWindow: () => frame.contentWindow,
    ...(options.functions === undefined ? {} : { functions: options.functions }),
    onConnected: ({ version, capabilities }) => {
      clearTimeout(handshakeTimer);
      onStateChange({ status: "connected", version, capabilities });
    },
    onUnsupported: () => {
      // Runs after the refusal was sent, so that the game learns the reason.
      queueMicrotask(() => end({ status: "failed", reason: "unsupported_version" }, "failed"));
    },
  });

  onStateChange({ status: "loading" });
  container.append(frame);

  return {
    send: (event, payload) => connection?.sendEvent(event, payload),
    close: () => {
      end({ status: "closed" }, "closed");
      return removed.promise;
    },
  };
}

function findRefusal(
  gameOrigin: string,
  trustedOrigins: readonly string[],
): GameFailure | undefined {
  if (gameOrigin === window.location.origin) return "platform_origin";
  return trustedOrigins.includes(gameOrigin) ? undefined : "untrusted_origin";
}

function createFrame(entry: URL, title: string): HTMLIFrameElement {
  const address = new URL(entry);
  address.searchParams.set(HOST_ORIGIN_PARAMETER, window.location.origin);
  const frame = document.createElement("iframe");
  frame.title = title;
  // The game keeps its own origin, which is never the origin of the platform.
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
  frame.referrerPolicy = "no-referrer";
  frame.src = address.href;
  return frame;
}

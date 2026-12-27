import {
  type Capability,
  type EventName,
  type EventPayloads,
  EVENTS,
  HANDSHAKE_VERSION,
  handshakeResultSchema,
  HOST_ORIGIN_PARAMETER,
  type IncomingMessage,
  isEventName,
  type MessageReceiver,
  type MessageTarget,
  METHODS,
  type PlatformMessage,
  platformMessageSchema,
  PROTOCOL,
  sessionEndedPayloadSchema,
  type SessionEndReason,
  SUPPORTED_VERSIONS,
} from "@knit-arcade/game-protocol";
import type { z } from "zod";

import { GameSdkError } from "./errors.ts";
import { type FunctionChannel, type GameFunctions, offerFunctions } from "./functions.ts";
import { PendingRequests } from "./pending-requests.ts";

/** The parts of `window` that the SDK uses. */
export interface GameWindow extends MessageReceiver {
  readonly parent: MessageTarget;
  readonly location: { readonly search: string };
}

export interface ConnectOptions {
  /** The origins of the platforms that this game may run in. */
  readonly trustedHostOrigins: readonly string[];
  /** What the game would like to use. The platform may grant less. */
  readonly capabilities?: readonly Capability[];
  readonly handshakeTimeoutMs?: number;
  readonly requestTimeoutMs?: number;
  /** Only needed outside of a browser. */
  readonly window?: GameWindow;
}

export interface GameConnection extends GameFunctions {
  readonly version: number;
  readonly sessionId: string;
  readonly capabilities: readonly Capability[];
  /** Asks the platform for a sign of life. Needs the capability `diagnostics`. */
  ping(): Promise<void>;
  /** Calls the listener once when the platform ends the session, also if that happened already. Returns a function that removes it. */
  onSessionEnded(listener: (reason: SessionEndReason) => void): () => void;
  /** Stops listening. Open requests fail. */
  close(): void;
}

const DEFAULT_TIMEOUT_MS = 5000;

/** Connects a game to the platform that shows it in a frame. */
export async function connectToHost(options: ConnectOptions): Promise<GameConnection> {
  const gameWindow = options.window ?? globalThis.window;
  const hostOrigin = findHostOrigin(gameWindow, options.trustedHostOrigins);
  const channel = new HostChannel(gameWindow, hostOrigin);
  try {
    const agreed = await channel.request(
      "handshake",
      {
        supportedVersions: SUPPORTED_VERSIONS,
        requestedCapabilities: options.capabilities ?? [],
      },
      handshakeResultSchema,
      options.handshakeTimeoutMs ?? DEFAULT_TIMEOUT_MS,
    );
    channel.version = agreed.version;
    const functions: FunctionChannel = {
      call: (method, payload, timeoutMs = options.requestTimeoutMs ?? DEFAULT_TIMEOUT_MS) =>
        channel.request(method, payload, METHODS[method].result, timeoutMs),
      listen: (event, listener) => channel.listen(event, listener),
    };
    return {
      ...agreed,
      ...offerFunctions(functions, agreed.capabilities),
      ping: async () => {
        await functions.call("diagnostics.ping", {});
      },
      onSessionEnded: (listener) => channel.onEnd(listener),
      close: () => channel.close(),
    };
  } catch (error) {
    channel.close();
    throw error;
  }
}

function findHostOrigin(gameWindow: GameWindow, trustedOrigins: readonly string[]): string {
  const origin = new URLSearchParams(gameWindow.location.search).get(HOST_ORIGIN_PARAMETER);
  if (origin === null || Object.is(gameWindow.parent, gameWindow)) {
    throw new GameSdkError("not_embedded", "The game does not run inside of the platform");
  }
  if (!trustedOrigins.includes(origin)) {
    throw new GameSdkError("untrusted_host", `The game does not trust ${origin}`);
  }
  return origin;
}

/** Sends messages to the platform, and takes messages from nobody else. */
class HostChannel {
  version = HANDSHAKE_VERSION;
  readonly #endListeners = new Set<(reason: SessionEndReason) => void>();
  #endReason: SessionEndReason | undefined;
  readonly #pending = new PendingRequests();
  readonly #window: GameWindow;
  readonly #hostOrigin: string;
  readonly #listeners = new Map<EventName, Set<(payload: unknown) => void>>();
  /** The last event of a name that a later listener still has to know. */
  readonly #kept = new Map<EventName, unknown>();
  #open = true;

  constructor(gameWindow: GameWindow, hostOrigin: string) {
    this.#window = gameWindow;
    this.#hostOrigin = hostOrigin;
    gameWindow.addEventListener("message", this.#receive);
  }

  request<T>(
    method: string,
    payload: unknown,
    schema: z.ZodType<T>,
    timeoutMs: number,
  ): Promise<T> {
    if (!this.#open) return Promise.reject(closedError());
    const id = crypto.randomUUID();
    const response = this.#pending.add(id, schema, timeoutMs);
    this.#window.parent.postMessage(
      { protocol: PROTOCOL, version: this.version, kind: "request", id, method, payload },
      this.#hostOrigin,
    );
    return response;
  }

  listen<E extends EventName>(event: E, listener: (payload: EventPayloads[E]) => void): () => void {
    const { payload: schema } = EVENTS[event];
    const receive = (payload: unknown): void => {
      const parsed = schema.safeParse(payload);
      if (parsed.success) listener(parsed.data);
    };
    const listeners = this.#listeners.get(event) ?? new Set();
    this.#listeners.set(event, listeners.add(receive));
    if (this.#kept.has(event)) {
      queueMicrotask(() => {
        if (listeners.has(receive)) receive(this.#kept.get(event));
      });
    }
    return () => listeners.delete(receive);
  }

  onEnd(listener: (reason: SessionEndReason) => void): () => void {
    this.#endListeners.add(listener);
    if (this.#endReason !== undefined) queueMicrotask(() => this.#announceEnd());
    return () => this.#endListeners.delete(listener);
  }

  close(): void {
    this.#open = false;
    this.#window.removeEventListener("message", this.#receive);
    this.#pending.failAll(closedError());
  }

  readonly #receive = (event: IncomingMessage): void => {
    if (event.source !== this.#window.parent || event.origin !== this.#hostOrigin) return;
    const message = platformMessageSchema.safeParse(event.data);
    if (message.success && message.data.version === this.version) this.#handle(message.data);
  };

  #handle(message: PlatformMessage): void {
    if (message.kind === "event") {
      this.#announce(message.name, message.payload);
    } else if (message.ok) {
      this.#pending.succeed(message.correlationId, message.result);
    } else {
      this.#pending.fail(message.correlationId, message.error);
    }
  }

  #announce(name: string, payload: unknown): void {
    if (name === "session.ended") this.#end(payload);
    // Other events come from a newer platform. They are ignored.
    if (!isEventName(name)) return;
    if (name === "preferences.changed") this.#kept.set(name, payload);
    for (const receive of this.#listeners.get(name) ?? []) receive(payload);
  }

  #end(payload: unknown): void {
    const ended = sessionEndedPayloadSchema.safeParse(payload);
    this.#endReason = ended.data?.reason ?? "closed";
    this.close();
    this.#announceEnd();
  }

  #announceEnd(): void {
    if (this.#endReason === undefined) return;
    const listeners = [...this.#endListeners];
    this.#endListeners.clear();
    for (const listener of listeners) listener(this.#endReason);
  }
}

function closedError(): GameSdkError {
  return new GameSdkError("closed", "The connection to the platform is closed");
}

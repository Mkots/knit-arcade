import type { IncomingMessage, MessageTarget } from "@knit-arcade/game-protocol";
import type { GameWindow } from "@knit-arcade/game-sdk";

export const PLATFORM_ORIGIN = "https://arcade.example";
export const GAME_ORIGIN = "https://games.example";

interface SentMessage {
  readonly data: unknown;
  readonly targetOrigin: string;
}

/** A window that can be told which message arrives from whom. */
class FakeWindow {
  readonly origin: string;
  readonly received: SentMessage[] = [];
  readonly #listeners = new Set<(event: IncomingMessage) => void>();

  constructor(origin: string) {
    this.origin = origin;
  }

  get listenerCount(): number {
    return this.#listeners.size;
  }

  addEventListener(_type: "message", listener: (event: IncomingMessage) => void): void {
    this.#listeners.add(listener);
  }

  removeEventListener(_type: "message", listener: (event: IncomingMessage) => void): void {
    this.#listeners.delete(listener);
  }

  /** Like a browser: a message for another origin does not arrive. */
  deliver(message: SentMessage, origin: string, source: unknown): void {
    this.received.push(message);
    if (message.targetOrigin !== this.origin) return;
    const data = structuredClone(message.data);
    queueMicrotask(() => {
      for (const listener of this.#listeners) listener({ data, origin, source });
    });
  }
}

export interface WindowPair {
  readonly platform: FakeWindow;
  readonly game: FakeWindow;
  /** The window of the game, as the platform sees it. */
  readonly gameHandle: MessageTarget;
  /** The window of the platform, as the game sees it. */
  readonly platformHandle: MessageTarget;
  /** What the SDK takes for `window`. */
  readonly gameWindow: GameWindow;
}

/** Two windows of different origins that can send messages to each other. */
export function createWindowPair(search = `?knit-host=${PLATFORM_ORIGIN}`): WindowPair {
  const platform = new FakeWindow(PLATFORM_ORIGIN);
  const game = new FakeWindow(GAME_ORIGIN);
  const gameHandle: MessageTarget = {
    postMessage: (data, targetOrigin) =>
      game.deliver({ data, targetOrigin }, PLATFORM_ORIGIN, platformHandle),
  };
  const platformHandle: MessageTarget = {
    postMessage: (data, targetOrigin) =>
      platform.deliver({ data, targetOrigin }, GAME_ORIGIN, gameHandle),
  };
  const gameWindow: GameWindow = {
    parent: platformHandle,
    location: { search },
    addEventListener: (type, listener) => game.addEventListener(type, listener),
    removeEventListener: (type, listener) => game.removeEventListener(type, listener),
  };
  return { platform, game, gameHandle, platformHandle, gameWindow };
}

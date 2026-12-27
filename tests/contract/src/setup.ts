import { connectGame, type GameFunctions, type PlatformConnection } from "@knit-arcade/game-host";
import type { HandshakeResult } from "@knit-arcade/game-protocol";
import { connectToHost, type ConnectOptions, type GameConnection } from "@knit-arcade/game-sdk";

import { createWindowPair, GAME_ORIGIN, PLATFORM_ORIGIN, type WindowPair } from "./fake-windows.ts";

interface Platform {
  readonly windows: WindowPair;
  readonly connection: PlatformConnection;
  readonly agreements: HandshakeResult[];
  readonly refusals: () => number;
}

interface PlatformOptions {
  readonly protocolVersions?: number[];
  readonly capabilities?: string[];
  readonly functions?: GameFunctions;
}

export function startPlatform(options: PlatformOptions = {}): Platform {
  const windows = createWindowPair();
  const agreements: HandshakeResult[] = [];
  let refusals = 0;
  const connection = connectGame({
    manifest: {
      protocolVersions: options.protocolVersions ?? [1],
      capabilities: options.capabilities ?? ["diagnostics"],
    },
    sessionId: "session-1",
    gameOrigin: GAME_ORIGIN,
    platformWindow: windows.platform,
    gameWindow: () => windows.gameHandle,
    ...(options.functions === undefined ? {} : { functions: options.functions }),
    onConnected: (agreement) => agreements.push(agreement),
    onUnsupported: () => {
      refusals += 1;
    },
  });
  return { windows, connection, agreements, refusals: () => refusals };
}

export function connectSdk(
  windows: WindowPair,
  options: Partial<ConnectOptions> = {},
): Promise<GameConnection> {
  return connectToHost({
    trustedHostOrigins: [PLATFORM_ORIGIN],
    capabilities: ["diagnostics"],
    window: windows.gameWindow,
    ...options,
  });
}

/** A request as a game writes it, for everything that the SDK never sends. */
export function request(fields: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    protocol: "knit-arcade",
    version: 1,
    kind: "request",
    id: "request-1",
    method: "diagnostics.ping",
    payload: {},
    ...fields,
  };
}

export function handshake(payload: Record<string, unknown> = {}): Record<string, unknown> {
  return request({
    method: "handshake",
    payload: { supportedVersions: [1], requestedCapabilities: ["diagnostics"], ...payload },
  });
}

/** Lets all messages arrive that were sent so far, and their answers. */
export async function settle(): Promise<void> {
  await new Promise((resolve) => {
    setImmediate(resolve);
  });
}

/** Sends messages as the game, and returns what the platform answers. */
export async function exchange(
  { windows }: Platform,
  ...messages: readonly unknown[]
): Promise<unknown[]> {
  const before = windows.game.received.length;
  for (const message of messages) windows.platformHandle.postMessage(message, PLATFORM_ORIGIN);
  await settle();
  return windows.game.received.slice(before).map(({ data }) => data);
}

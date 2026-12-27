import {
  connectPlayableGame,
  type OpenSocket,
  type PaidSession,
  type PlaySession,
  type PlayState,
} from "@knit-arcade/game-host";
import type { EventName } from "@knit-arcade/game-protocol";
import type { GameConnection } from "@knit-arcade/game-sdk";
import {
  type ByeReason,
  type ClientMessage,
  clientMessageSchema,
  type ServerMessage,
} from "@knit-arcade/play-protocol";
import { expect, vi } from "vitest";
import { z } from "zod";

import { createWindowPair, GAME_ORIGIN, type WindowPair } from "./fake-windows.ts";
import { connectSdk } from "./setup.ts";

type Welcome = Extract<ServerMessage, { type: "welcome" }>;

/** One connection of the page, seen from the Game Server. */
interface ServedConnection {
  readonly received: ClientMessage[];
  /** The messages without `ping`. */
  readonly messages: () => ClientMessage[];
  readonly send: (message: ServerMessage) => void;
  readonly bye: (reason: ByeReason) => void;
  /** Cuts the connection without a word. */
  readonly cut: () => void;
  readonly isClosed: () => boolean;
}

interface GameServerStandIn {
  readonly openSocket: OpenSocket;
  readonly connections: readonly ServedConnection[];
  readonly newest: () => ServedConnection;
}

/** The transport of the play protocol, in which the test is the Game Server. */
function standInForGameServer(): GameServerStandIn {
  const connections: ServedConnection[] = [];
  return {
    connections,
    newest: () => {
      const connection = connections.at(-1);
      if (connection === undefined) throw new Error("The page is not connected");
      return connection;
    },
    openSocket: ({ onOpen, onText, onClose }) => {
      const received: ClientMessage[] = [];
      let isClosed = false;
      const close = (): void => {
        isClosed = true;
        onClose();
      };
      const send = (message: ServerMessage): void => onText(JSON.stringify(message));
      connections.push({
        received,
        messages: () => received.filter(({ type }) => type !== "ping"),
        send,
        bye: (reason) => {
          send({ type: "bye", reason });
          close();
        },
        cut: close,
        isClosed: () => isClosed,
      });
      queueMicrotask(onOpen);
      return {
        send: (text) => received.push(clientMessageSchema.parse(JSON.parse(text))),
        close: () => {
          isClosed = true;
        },
      };
    },
  };
}

interface PlatformStandIn extends PaidSession {
  readonly begin: ReturnType<typeof vi.fn<PaidSession["begin"]>>;
  readonly renew: ReturnType<typeof vi.fn<PaidSession["renew"]>>;
  readonly cancel: ReturnType<typeof vi.fn<PaidSession["cancel"]>>;
}

/** The platform for one paid session. A test counts its calls, and changes its answers. */
export function standInForPlatform(): PlatformStandIn {
  let tickets = 0;
  const open = () => {
    tickets += 1;
    return { status: "open", ticket: `ticket-${tickets}`, continueTicket: null } as const;
  };
  return {
    begin: vi.fn<PaidSession["begin"]>(async () => open()),
    renew: vi.fn<PaidSession["renew"]>(async () => open()),
    cancel: vi.fn<PaidSession["cancel"]>(async () => "cancelled"),
  };
}

export function welcome(fields: Partial<Welcome> = {}): Welcome {
  return {
    type: "welcome",
    mode: "paid",
    resumed: false,
    phase: "running",
    ack: 0,
    serverSeq: 1,
    view: { floor: 1 },
    sessionLeftMs: 870_000,
    interruptionLeftMs: 60_000,
    ...fields,
  };
}

/** A name and the content of an event, without its envelope. */
type TestEvent = readonly [name: string, payload: unknown];

const eventSchema = z.object({ kind: z.literal("event"), name: z.string(), payload: z.unknown() });

interface Frame {
  readonly windows: WindowPair;
  readonly server: GameServerStandIn;
  readonly session: PlaySession;
  readonly states: readonly PlayState[];
  readonly state: () => PlayState | undefined;
  /** Loads the document of the game, like the first time or again. */
  readonly load: () => Promise<GameConnection>;
  /** Every event that the game got. */
  readonly events: () => TestEvent[];
}

const GROUPS = ["play", "purchases", "storage", "progress"] as const;

/** A frame with a game that can play sessions. Without a platform, it plays demos. */
export function openFrame(paid?: PaidSession): Frame {
  const windows = createWindowPair();
  const server = standInForGameServer();
  const states: PlayState[] = [];
  const { session } = connectPlayableGame(
    {
      manifest: { protocolVersions: [1], capabilities: [...GROUPS] },
      sessionId: "session-1",
      gameOrigin: GAME_ORIGIN,
      platformWindow: windows.platform,
      gameWindow: () => windows.gameHandle,
      onConnected: () => undefined,
      onUnsupported: () => undefined,
    },
    {
      gameId: "sandbox",
      openSocket: server.openSocket,
      ...(paid === undefined ? {} : { paid }),
      onPlayChange: (state) => states.push(state),
    },
  );
  return {
    windows,
    server,
    session,
    states,
    state: () => states.at(-1),
    load: () => connectSdk(windows, { capabilities: GROUPS }),
    events: () =>
      windows.game.received.flatMap(({ data }) => {
        const event = eventSchema.safeParse(data).data;
        return event === undefined ? [] : [[event.name, event.payload] as const];
      }),
  };
}

/** Lets everything happen that waits for nothing but its turn. */
export async function proceed(ms = 0): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
}

/** A frame whose session runs. */
export async function openRunningFrame(paid?: PaidSession, fields: Partial<Welcome> = {}) {
  const frame = openFrame(paid);
  const game = await frame.load();
  const play = expectPlay(game);
  await play.ready("1.2.0");
  await proceed();
  const mode = paid === undefined ? "demo" : "paid";
  frame.server.newest().send(welcome({ mode, ...fields }));
  await proceed();
  return { ...frame, game, play };
}

export function expectPlay({ play }: GameConnection): NonNullable<GameConnection["play"]> {
  if (play === undefined) throw new Error("The game may not play");
  return play;
}

/** Expects the events with these names, in this order, and nothing else. */
export function expectNames(events: readonly TestEvent[], names: readonly EventName[]): void {
  expect(events.map(([name]) => name)).toEqual(names);
}

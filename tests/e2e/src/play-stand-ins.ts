import { randomUUID } from "node:crypto";

import { PLAY, SANDBOX, WEB } from "@knit-arcade/browser/addresses";
import { PLAYABLE } from "@knit-arcade/browser/registry";
import { type GameSession, type Wallet, walletSchema } from "@knit-arcade/contracts";
import {
  BYE_CLOSE_CODES,
  type ByeReason,
  type ClientMessage,
  clientMessageSchema,
  type ServerMessage,
} from "@knit-arcade/play-protocol";
import {
  expect,
  type FrameLocator,
  type Page,
  type Route,
  type WebSocketRoute,
} from "@playwright/test";
import { z } from "zod";

type Welcome = Extract<ServerMessage, { type: "welcome" }>;
type Answers = (message: ClientMessage) => readonly ServerMessage[] | undefined;

interface GameServerStandIn {
  /** What the page sent, without `ping`. */
  readonly received: readonly ClientMessage[];
  readonly connections: () => number;
  /** Sends a message over the newest connection. */
  readonly send: (message: ServerMessage) => void;
  /** Says why, and closes the newest connection. */
  readonly bye: (reason: ByeReason) => Promise<void>;
  /** Cuts the newest connection without a word. */
  readonly cut: () => Promise<void>;
  /** From now on, every new connection is closed at once, until it is called with false. */
  readonly refuseConnections: (isRefusing: boolean) => void;
  /** Waits for a message of this type. */
  readonly waitFor: (type: ClientMessage["type"], count?: number) => Promise<void>;
}

/**
 * Takes the place of the Game Server for one page, before it is opened. Without `answers`, or when it returns undefined, a
 * `hello` starts a game, each command is applied and shown in the view, and `exit` ends the session.
 */
export async function standInForGameServer(
  page: Page,
  answers: Answers = () => undefined,
): Promise<GameServerStandIn> {
  const received: ClientMessage[] = [];
  const sockets: WebSocketRoute[] = [];
  let isRefusing = false;

  const newest = (): WebSocketRoute => {
    const socket = sockets.at(-1);
    if (socket === undefined) throw new Error("The page is not connected");
    return socket;
  };

  await page.routeWebSocket(`${PLAY}/v1/play`, async (socket) => {
    if (isRefusing) return socket.close({ code: 4503 });
    sockets.push(socket);
    const game = createGame();
    socket.onMessage((data) => {
      const message = clientMessageSchema.parse(JSON.parse(data.toString()));
      if (message.type === "ping") return send(socket, { type: "pong" });
      received.push(message);
      for (const reply of answers(message) ?? game(message)) send(socket, reply);
    });
  });

  return {
    received,
    connections: () => sockets.length,
    send: (message) => send(newest(), message),
    bye: async (reason) => {
      send(newest(), { type: "bye", reason });
      await newest().close({ code: BYE_CLOSE_CODES[reason] });
    },
    cut: () => newest().close({ code: 4000 }),
    refuseConnections: (value) => {
      isRefusing = value;
    },
    waitFor: (type, count = 1) =>
      expect
        .poll(() => received.filter((message) => message.type === type).length)
        .toBeGreaterThanOrEqual(count),
  };
}

function send(socket: WebSocketRoute, message: ServerMessage): void {
  socket.send(JSON.stringify(message));
}

/** The answer to a `hello`. */
function welcome(fields: Partial<Welcome> = {}): Welcome {
  return {
    type: "welcome",
    mode: "demo",
    resumed: false,
    phase: "running",
    ack: 0,
    serverSeq: 1,
    view: { commands: 0 },
    sessionLeftMs: 870_000,
    interruptionLeftMs: 60_000,
    ...fields,
  };
}

/** A game that counts its commands. */
function createGame(): (message: ClientMessage) => readonly ServerMessage[] {
  return (message) => {
    switch (message.type) {
      case "hello":
        return [welcome({ mode: message.mode })];
      case "command": {
        const { seq } = message;
        const view = { commands: seq, last: message.body };
        return [
          { type: "ack", seq },
          { type: "state", serverSeq: seq + 1, ack: seq, view },
        ];
      }
      case "exit":
        return [
          { type: "ended", outcome: "abandoned", score: 120, performance: 300 },
          { type: "bye", reason: "ended" },
        ];
      case "continue":
      case "ping":
        return [];
    }
  };
}

/** What the launch panel would write into the history. */
type Launch =
  | { readonly mode: "demo" }
  | { readonly mode: "paid"; readonly stake: number; readonly operationKey: string };

/** The sandbox in the frame of the play page. */
export const gameIn = (page: Page): FrameLocator =>
  page.frameLocator('iframe[title="Game Sandbox"]');

/** Opens the play page with a choice, as a visitor who comes from the launch panel. */
export async function openWithChoice(
  page: Page,
  launch: Launch = { mode: "paid", stake: 10, operationKey: randomUUID() },
): Promise<void> {
  await page.goto("/settings");
  // The router clears the state of an entry that it does not recognize as one of its own.
  await page.evaluate(
    ([state, path]) => {
      const own: unknown = window.history.state;
      window.history.pushState(Object.assign({}, own, state), "", path);
    },
    [{ launch }, `/play/${PLAYABLE}`] as const,
  );
  await page.reload();
}

/** The game says that it is ready, and the first state arrives. */
export async function beReady(page: Page): Promise<void> {
  await gameIn(page).getByRole("button", { name: "Be ready" }).click();
  await expect(gameIn(page).getByLabel("State", { exact: true })).toContainText('"commands"');
}

interface PlatformRequest {
  readonly method: string;
  /** Behind `/api`. */
  readonly path: string;
  readonly key: string | undefined;
  readonly body: unknown;
}

interface PlatformStandIn {
  readonly requests: readonly PlatformRequest[];
  /** The paid session that the platform has, if there is one. A test changes it like the platform would. */
  session: GameSession | undefined;
  /** The balance of the player. Purchases change it. */
  beads: number;
  /** How often a stake was charged. */
  readonly charges: () => number;
}

const attemptSchema = z.object({ extraAttemptOf: z.uuid() });
const startSchema = z.object({ gameId: z.string(), stake: z.literal([10, 20, 50, 100]) });

/** A paid session of the sandbox. */
export function paidSession(gameId: string, fields: Partial<GameSession> = {}): GameSession {
  return {
    id: randomUUID(),
    game: { id: gameId, title: "Game Sandbox" },
    state: "charged",
    manifest: {
      id: gameId,
      title: "Game Sandbox",
      entryUrl: `${SANDBOX}/`,
      protocolVersions: [1],
      capabilities: ["diagnostics", "play", "purchases", "storage", "progress", "preferences"],
    },
    stake: 10,
    tournamentId: null,
    chargedAt: "2026-12-27T12:00:00.000Z",
    startedAt: null,
    endedAt: null,
    continues: [],
    offer: null,
    result: null,
    effects: null,
    refund: null,
    ...fields,
  };
}

function describeWallet(beads: number): Wallet {
  const refill = { state: "balance_sufficient", belowBeads: 10, fillsUpTo: 500, nextAt: null };
  return walletSchema.parse({ beads, stitches: 0, refill });
}

function answer(route: Route, status: number, body: unknown): Promise<void> {
  return route.fulfill({ status, json: body });
}

function refuse(route: Route, status: number, code: string): Promise<void> {
  return answer(route, status, { error: { code, message: "Refused", requestId: "request-1" } });
}

/**
 * Takes the place of the Platform API for one page. It records every request behind the gateway, and answers those about game
 * sessions. A test that needs another answer adds a route of its own afterwards.
 */
export async function standInForPlatform(
  page: Page,
  session?: GameSession,
): Promise<PlatformStandIn> {
  const requests: PlatformRequest[] = [];
  const keys = new Set<string | undefined>();
  const platform: PlatformStandIn = {
    requests,
    session,
    beads: 1000,
    charges: () => keys.size,
  };

  const start = ({ body, key }: PlatformRequest): object => {
    const ended = platform.session;
    const { gameId, stake } =
      attemptSchema.safeParse(body).success && ended !== undefined
        ? { gameId: ended.game.id, stake: ended.stake }
        : startSchema.parse(body);
    if (!keys.has(key) || platform.session === undefined) {
      platform.beads -= stake;
      platform.session = paidSession(gameId, { stake });
      keys.add(key);
    }
    return { session: platform.session, ticket: "ticket-start" };
  };

  const list = (route: Route, state: string | null): Promise<void> => {
    const known = platform.session;
    const isOpen = known !== undefined && !["settled", "refunded"].includes(known.state);
    const fits = known !== undefined && isOpen === (state === "open");
    return answer(route, 200, { sessions: fits ? [known] : [] });
  };

  /** Takes the offered continue. The game goes on when the Game Server says so. */
  const sellContinue = (route: Route, key: string | undefined): Promise<void> => {
    const known = platform.session;
    if (known === undefined || known.offer === null) return refuse(route, 409, "no_offer");
    const { number, price } = known.offer;
    if (!keys.has(key)) {
      platform.beads -= price;
      keys.add(key);
    }
    platform.session = { ...known, continues: [{ number, price, state: "bought" }] };
    return answer(route, 201, { session: platform.session, continueTicket: "ticket-continue" });
  };

  const answerOne = (
    route: Route,
    { path, key }: Pick<PlatformRequest, "path" | "key">,
  ): Promise<void> => {
    const action = path.split("/")[4];
    const known = platform.session;
    if (known === undefined) return refuse(route, 404, "not_found");
    if (action === undefined) return answer(route, 200, known);
    if (action === "ticket") {
      return answer(route, 200, { ticket: "ticket-again", continueTicket: null });
    }
    if (action === "continues") return sellContinue(route, key);
    if (action !== "cancel") return refuse(route, 404, "not_found");
    const refund = { reason: "player_cancelled", amount: known.stake } as const;
    platform.session = { ...known, state: "refunded", refund };
    return answer(route, 200, { session: platform.session });
  };

  await page.route(`${WEB}/api/v1/**`, async (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    const request = {
      method: route.request().method(),
      path: pathname.slice("/api".length),
      key: route.request().headers()["idempotency-key"],
      body: z.unknown().parse(route.request().postDataJSON()),
    };
    requests.push(request);
    const [, , group, id] = request.path.split("/");
    if (group === "wallet" && id === undefined)
      return answer(route, 200, describeWallet(platform.beads));
    if (group !== "game-sessions") return refuse(route, 404, "not_found");
    if (id !== undefined) return answerOne(route, request);
    if (request.method === "GET") return list(route, searchParams.get("state"));
    return answer(route, 201, start(request));
  });
  return platform;
}

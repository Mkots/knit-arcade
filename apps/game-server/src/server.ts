import { once } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { Duplex } from "node:stream";

import { MAX_CLIENT_MESSAGE_BYTES } from "@knit-arcade/play-protocol";
import type { Logger } from "pino";
import { type RawData, type WebSocket, WebSocketServer } from "ws";

import { isOriginAllowed } from "./admission.ts";
import type { Clock } from "./clock.ts";
import type { GameServerConfig } from "./config.ts";
import type { PlaySocket } from "./outbox.ts";
import { createPlay, type Play } from "./play.ts";
import { createProcessStarter, superviseWorker } from "./supervisor.ts";

export interface ServerOptions {
  readonly settings: Omit<GameServerConfig, "reports" | "logLevel">;
  /** The only address of this computer that is listened on. Without it, every one is. */
  readonly host?: string;
  /** The file that runs the module of a game, whose identifier it gets as argument. */
  readonly workerEntry: string;
  /** The identifiers of the games. */
  readonly games: readonly string[];
  readonly clock: Clock;
  readonly logger: Logger;
}

export interface GameServer {
  readonly port: number;
  /** Refuses new connections at once and ends every session, within 8 seconds. */
  readonly stop: () => Promise<void>;
}

const PLAY_PATH = "/v1/play";

/** Runs the modules of all games behind one address. It knows neither a player nor a store. */
export async function startGameServer(options: ServerOptions): Promise<GameServer> {
  const { settings, workerEntry, clock, logger } = options;
  const startProcess = createProcessStarter(workerEntry);
  const play = createPlay({
    ...settings,
    games: options.games,
    startWorker: (gameId, events) =>
      superviseWorker({ gameId, clock, logger, startProcess, ...events }),
    clock,
    logger,
    fetch,
  });

  const http = createServer((request, response) => answerHealth(play, request, response));
  const sockets = new WebSocketServer({
    noServer: true,
    // A page that sends a little too much still learns why it is closed.
    maxPayload: 2 * MAX_CLIENT_MESSAGE_BYTES,
    perMessageDeflate: false,
  });
  let isStopping = false;
  http.on("upgrade", (request, socket, head) => {
    const status = checkUpgrade(request, settings.platformOrigins, isStopping);
    if (status !== undefined) return refuseUpgrade(socket, status);
    sockets.handleUpgrade(request, socket, head, (webSocket) =>
      connect(webSocket, play, readAddress(request)),
    );
  });
  http.listen(settings.port, options.host);
  await once(http, "listening");
  const address = http.address();
  if (address === null || typeof address === "string") throw new Error("No port");

  return {
    port: address.port,
    stop: async () => {
      isStopping = true;
      http.close();
      await play.stop();
      for (const client of sockets.clients) client.terminate();
      http.closeAllConnections();
    },
  };
}

function answerHealth(play: Play, request: IncomingMessage, response: ServerResponse): void {
  const answer = (status: number, body: object): void => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(body));
  };
  if (request.url === "/health/live") return answer(200, { status: "alive" });
  if (request.url !== "/health/ready") return answer(404, { status: "not_found" });
  if (play.isReady()) answer(200, { status: "ready" });
  else answer(503, { status: "unavailable" });
}

type UpgradeRefusal = "404 Not Found" | "403 Forbidden" | "503 Service Unavailable";

/** Refuses before the WebSocket is open, so that a foreign page learns nothing. */
function checkUpgrade(
  { url = "", headers }: IncomingMessage,
  origins: readonly string[],
  isStopping: boolean,
): UpgradeRefusal | undefined {
  if (url.split("?")[0] !== PLAY_PATH) return "404 Not Found";
  if (!isOriginAllowed(headers.origin, origins)) return "403 Forbidden";
  return isStopping ? "503 Service Unavailable" : undefined;
}

function refuseUpgrade(socket: Duplex, status: UpgradeRefusal): void {
  socket.on("error", () => socket.destroy());
  socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

/** The proxy adds the address that it saw as the last one. What stands before it comes from the visitor. */
function readAddress({ headers, socket }: IncomingMessage): string {
  const forwarded = [headers["x-forwarded-for"] ?? []].flat().join(",");
  return forwarded.split(",").at(-1)?.trim() || (socket.remoteAddress ?? "");
}

function connect(webSocket: WebSocket, play: Play, address: string): void {
  const socket: PlaySocket = {
    send: (text, onSent) => webSocket.send(text, onSent),
    bufferedAmount: () => webSocket.bufferedAmount,
    close: (code) => webSocket.close(code),
    terminate: () => webSocket.terminate(),
    pause: () => webSocket.pause(),
    resume: () => webSocket.resume(),
  };
  const page = play.open(socket, address);
  webSocket.on("message", (data, isBinary) =>
    page.handleMessage(isBinary ? undefined : toText(data)),
  );
  webSocket.on("close", page.handleClose);
  // Every error is followed by `close`.
  webSocket.on("error", () => undefined);
}

function toText(data: RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString();
  return Buffer.from(data instanceof ArrayBuffer ? new Uint8Array(data) : data).toString();
}

import { once } from "node:events";

import {
  type ClientMessage,
  type ServerMessage,
  serverMessageSchema,
} from "@knit-arcade/play-protocol";
import { vi } from "vitest";
import { WebSocket } from "ws";

/** The origin whose pages may connect in these tests. */
export const PLATFORM_ORIGIN = "https://knit-arcade.example";

type Type = ServerMessage["type"];
type Message<Wanted extends Type> = Extract<ServerMessage, { type: Wanted }>;

export interface PlayClient {
  readonly received: readonly ServerMessage[];
  /** Everything that arrived, as it was sent. */
  readonly texts: readonly string[];
  readonly send: (message: ClientMessage | object) => void;
  readonly command: (seq: number, body: object) => void;
  readonly hello: (fields?: object) => void;
  /** Waits for a message of this type that arrives from now on, or has already arrived and fits. */
  readonly waitFor: <Wanted extends Type>(
    type: Wanted,
    fits?: (message: Message<Wanted>) => boolean,
  ) => Promise<Message<Wanted>>;
  /** Resolves with the reason that the server gave, and the code of the end. */
  readonly closed: Promise<{ readonly reason: string | undefined; readonly code: number }>;
  /** Cuts the connection without a word. */
  readonly cut: () => void;
}

/** A page that speaks the play protocol. */
export async function connectPage(port: number): Promise<PlayClient> {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/v1/play`, { origin: PLATFORM_ORIGIN });
  const received: ServerMessage[] = [];
  const texts: string[] = [];
  socket.on("message", (data: Buffer) => {
    const content = data.toString();
    texts.push(content);
    received.push(serverMessageSchema.parse(JSON.parse(content)));
  });
  const closed = new Promise<{ reason: string | undefined; code: number }>((resolve) => {
    socket.on("close", (code) => {
      const last = received.at(-1);
      resolve({ reason: last?.type === "bye" ? last.reason : undefined, code });
    });
  });
  await once(socket, "open");
  const alive = setInterval(() => socket.send(JSON.stringify({ type: "ping" })), 5000);
  void closed.then(() => clearInterval(alive));

  const send = (message: object): void => socket.send(JSON.stringify(message));
  return {
    received,
    texts,
    send,
    closed,
    command: (seq, body) => send({ type: "command", seq, body }),
    hello: (fields = { mode: "demo" }) =>
      send({ type: "hello", gameId: "counter", clientVersion: "1.0.0", ...fields }),
    waitFor: <Wanted extends Type>(
      type: Wanted,
      fits: (message: Message<Wanted>) => boolean = () => true,
    ) =>
      vi.waitFor(
        () => {
          const isWanted = (message: ServerMessage): message is Message<Wanted> =>
            message.type === type;
          const found = received.filter(isWanted).find(fits);
          if (found === undefined) throw new Error(`No fitting message of the type ${type}`);
          return found;
        },
        { timeout: 30_000, interval: 10 },
      ),
    cut: () => socket.terminate(),
  };
}

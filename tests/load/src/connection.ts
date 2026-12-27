import {
  type ByeReason,
  type ClientMessage,
  PING_INTERVAL_MS,
  type ServerMessage,
  serverMessageSchema,
} from "@knit-arcade/play-protocol";
import { WebSocket } from "ws";

interface Address {
  /** The origin of the Game Server, such as `ws://localhost:4614`. */
  readonly url: string;
  /** The origin of the platform, which a browser sends. */
  readonly origin: string;
  /** Without a proxy in front of the Game Server, the generator says from where a guest comes. */
  readonly forwardedFor?: string;
}

export interface Connection {
  readonly send: (message: ClientMessage) => void;
  /** Resolves with the reason that the Game Server gave, or nothing if the connection just broke. */
  readonly closed: Promise<ByeReason | undefined>;
  readonly cut: () => void;
}

/** Speaks the play protocol as a page does. A message that breaks the protocol ends the connection. */
export function connect(
  { url, origin, forwardedFor }: Address,
  { hello, receive }: { hello: ClientMessage; receive: (message: ServerMessage) => void },
): Connection {
  const socket = new WebSocket(new URL("/v1/play", url), {
    origin,
    headers: forwardedFor === undefined ? {} : { "x-forwarded-for": forwardedFor },
  });
  const send = (message: ClientMessage): void => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  };
  let reason: ByeReason | undefined;
  socket.on("open", () => send(hello));
  socket.on("message", (data: Buffer) => {
    const message = readMessage(data.toString());
    if (message === undefined) {
      socket.terminate();
      return;
    }
    if (message.type === "bye") ({ reason } = message);
    receive(message);
  });
  const alive = setInterval(() => send({ type: "ping" }), PING_INTERVAL_MS);
  const { promise: closed, resolve } = Promise.withResolvers<ByeReason | undefined>();
  // Always followed by the end of the connection.
  socket.on("error", () => {});
  socket.on("close", () => {
    clearInterval(alive);
    resolve(reason);
  });
  return { send, closed, cut: () => socket.terminate() };
}

function readMessage(text: string): ServerMessage | undefined {
  try {
    return serverMessageSchema.parse(JSON.parse(text));
  } catch {
    return undefined;
  }
}

import {
  type ByeReason,
  type ClientMessage,
  type Hello,
  PING_INTERVAL_MS,
  type ServerMessage,
  serverMessageSchema,
  SILENCE_TIMEOUT_MS,
} from "@knit-arcade/play-protocol";

export interface SocketEvents {
  readonly onOpen: () => void;
  readonly onText: (text: string) => void;
  /** Also when it could not be opened. */
  readonly onClose: () => void;
}

export interface Socket {
  readonly send: (text: string) => void;
  readonly close: () => void;
}

/** Opens a connection to the Game Server. */
export type OpenSocket = (events: SocketEvents) => Socket;

/** `address` is the origin of the Game Server, such as `wss://play.example`. */
export function openWebSocket(address: string): OpenSocket {
  return ({ onOpen, onText, onClose }) => {
    const socket = new WebSocket(new URL("/v1/play", address));
    socket.addEventListener("open", onOpen);
    socket.addEventListener("message", ({ data }: MessageEvent<unknown>) => {
      if (typeof data === "string") onText(data);
    });
    socket.addEventListener("close", onClose);
    return { send: (text) => socket.send(text), close: () => socket.close() };
  };
}

export type PlayMessage = Exclude<ServerMessage, { type: "bye" | "pong" }>;

/** Why a connection is over. `lost` is every end without a word of the server. */
export type ConnectionEnd = ByeReason | "lost";

interface ServerConnectionOptions {
  readonly openSocket: OpenSocket;
  readonly hello: Hello;
  readonly onMessage: (message: PlayMessage) => void;
  /** Called once, unless this side closes the connection. */
  readonly onEnd: (reason: ConnectionEnd) => void;
}

export interface ServerConnection {
  readonly send: (message: ClientMessage) => void;
  readonly close: () => void;
}

/** One connection to the Game Server, which is lost when the server is silent. */
export function connectToServer(options: ServerConnectionOptions): ServerConnection {
  let isOpen = true;

  const close = (): void => {
    isOpen = false;
    clearTimeout(silence);
    clearTimeout(ping);
    socket.close();
  };
  const end = (reason: ConnectionEnd): void => {
    if (!isOpen) return;
    close();
    options.onEnd(reason);
  };
  const send = (message: ClientMessage): void => {
    if (!isOpen) return;
    clearTimeout(ping);
    ping = setTimeout(() => send({ type: "ping" }), PING_INTERVAL_MS);
    socket.send(JSON.stringify(message));
  };
  const watch = () => setTimeout(() => end("lost"), SILENCE_TIMEOUT_MS);

  let ping: ReturnType<typeof setTimeout> | undefined;
  let silence = watch();
  const socket = options.openSocket({
    onOpen: () => send(options.hello),
    onClose: () => end("lost"),
    onText: (text) => {
      if (!isOpen) return;
      clearTimeout(silence);
      silence = watch();
      const message = read(text);
      if (message?.type === "bye") end(message.reason);
      else if (message !== undefined && message.type !== "pong") options.onMessage(message);
    },
  });
  return { send, close };
}

/** A message that this version does not know is ignored. */
function read(text: string): ServerMessage | undefined {
  try {
    return serverMessageSchema.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
}

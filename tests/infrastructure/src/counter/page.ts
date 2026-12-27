import { type ServerMessage, serverMessageSchema } from "@knit-arcade/play-protocol";
import { WebSocket } from "undici";
import { vi } from "vitest";

interface PlayPage {
  /** Everything that arrived, as it was sent. */
  readonly texts: readonly string[];
  readonly send: (message: object) => void;
  readonly waitFor: (type: ServerMessage["type"]) => Promise<ServerMessage>;
  readonly close: () => void;
}

/** Speaks the play protocol like a page of the platform, and asks for a session. */
export async function openPage(address: string, hello: object): Promise<PlayPage> {
  const socket = new WebSocket(`${address}/v1/play`, {
    headers: { origin: "https://knit-arcade.win" },
  });
  const texts: string[] = [];
  socket.addEventListener("message", ({ data }) => void texts.push(String(data)));
  const send = (message: object): void => socket.send(JSON.stringify(message));
  await vi.waitFor(() => {
    if (socket.readyState !== WebSocket.OPEN) throw new Error("The page is not connected");
  }, 30_000);
  send({ type: "hello", clientVersion: "1.0.0", ...hello });
  // The server ends a connection that is silent.
  const alive = setInterval(() => send({ type: "ping" }), 5000);
  socket.addEventListener("close", () => clearInterval(alive));
  return {
    texts,
    send,
    close: () => socket.close(),
    waitFor: (type) =>
      vi.waitFor(
        () => {
          const found = texts
            .map((content) => serverMessageSchema.parse(JSON.parse(content)))
            .find((message) => message.type === type);
          if (found === undefined) throw new Error(`No message of the type ${type}`);
          return found;
        },
        { timeout: 30_000, interval: 20 },
      ),
  };
}

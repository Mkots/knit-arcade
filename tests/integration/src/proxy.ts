import { once } from "node:events";
import { type AddressInfo, connect, createServer, type Socket } from "node:net";

interface Proxy {
  readonly port: number;
  /** Keeps back what clients send from now on. Resolves when something with this text was kept back. */
  hold(text: string): Promise<void>;
  /** Passes on what was kept back, and everything after it. */
  release(): void;
  /** Loses everything without closing a connection, as a broken network does. */
  silence(): void;
  /** Lets new connections work again. Those from before stay silent. */
  restore(): void;
  /** The last bytes that a client sent. */
  lastSent(): Buffer | undefined;
}

/** Stands between the API and a store, and disturbs their connection. */
export async function startProxy(
  { hostname, port }: URL,
  ownPort = 0,
): Promise<Proxy & AsyncDisposable> {
  const sockets = new Set<Socket>();
  const silenced = new Set<Socket>();
  let held:
    | { readonly flush: (() => void)[]; readonly text: string; readonly onText: () => void }
    | undefined;
  let last: Buffer | undefined;
  let isSilent = false;

  const server = createServer((client) => {
    const store = connect(Number(port), hostname);
    for (const [from, to] of [
      [client, store],
      [store, client],
    ] as const) {
      sockets.add(from);
      if (isSilent) silenced.add(from);
      from.on("error", () => {});
      from.on("close", () => to.destroy());
    }
    client.on("data", (data: Buffer) => {
      if (silenced.has(client)) return;
      last = data;
      if (held === undefined) {
        store.write(data);
      } else {
        held.flush.push(() => store.write(data));
        if (data.includes(held.text)) held.onText();
      }
    });
    store.on("data", (data) => {
      if (!silenced.has(store)) client.write(data);
    });
  });
  server.listen(ownPort, "127.0.0.1");
  await once(server, "listening");
  const address: AddressInfo | string | null = server.address();
  if (address === null || typeof address === "string") throw new Error("No port");

  return {
    port: address.port,
    hold: (text) =>
      new Promise((resolve) => {
        held = { flush: [], text, onText: resolve };
      }),
    release: () => {
      const flush = held?.flush ?? [];
      held = undefined;
      for (const write of flush) write();
    },
    silence: () => {
      isSilent = true;
      for (const socket of sockets) silenced.add(socket);
    },
    restore: () => {
      isSilent = false;
    },
    lastSent: () => last,
    [Symbol.asyncDispose]: async () => {
      for (const socket of sockets) socket.destroy();
      server.close();
      await once(server, "close");
    },
  };
}

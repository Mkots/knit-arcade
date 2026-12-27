import { once } from "node:events";
import { createServer } from "node:http";
import { text } from "node:stream/consumers";

/** What the platform knows about a player, and the Game Server must not. */
export const PLAYER = {
  accountId: "0b5e8f6e-3f0e-4d5c-9a52-5a1f1c1d7a11",
  nickname: "Nova-of-the-loom",
  email: "nova@example.com",
  balance: 987_654_321,
};

const ANSWER = {
  remainingSeconds: 870,
  offerSeconds: 780,
  leaseSeconds: 60,
  renewEverySeconds: 10,
  disconnectSeconds: 60,
  maxContinues: 2,
  offer: null,
  state: "settled",
  ...PLAYER,
  player: PLAYER,
};

interface Platform extends AsyncDisposable {
  readonly port: number;
  /** The path and the body of each report. */
  readonly reports: readonly string[];
}

/** The internal port of the Platform API. It accepts everything, and its answers say more than they should. */
export async function startPlatform(): Promise<Platform> {
  const reports: string[] = [];
  const server = createServer(async (request, response) => {
    reports.push(`${request.url} ${await text(request)}`);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(ANSWER));
  });
  // A container reaches it through the bridge of Docker.
  server.listen(0, "0.0.0.0");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("No port");
  return {
    port: address.port,
    reports,
    [Symbol.asyncDispose]: async () => {
      server.closeAllConnections();
      server.close();
      await once(server, "close");
    },
  };
}

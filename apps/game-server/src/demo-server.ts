import { systemClock } from "./clock.ts";
import { type GameServer, type ServerOptions, startGameServer } from "./server.ts";

type DemoServerOptions = Pick<ServerOptions, "games" | "workerEntry" | "logger"> & {
  readonly host: string;
  readonly port: number;
  readonly platformOrigins: readonly string[];
};

/** Runs without a platform. It knows no key, so every ticket is invalid and only demos can start. They report nothing. */
export function startDemoServer(options: DemoServerOptions): Promise<GameServer> {
  const { host, port, platformOrigins, ...others } = options;
  return startGameServer({
    ...others,
    host,
    settings: { port, platformOrigins, internalApiUrl: "", credential: "", ticketKeys: new Map() },
    clock: systemClock,
  });
}

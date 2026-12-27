import { fileURLToPath } from "node:url";

import { startDemoServer } from "@knit-arcade/game-server/demo";
import { pino } from "pino";
import { createServer, type ViteDevServer } from "vite";

const HOST = "127.0.0.1";
const PAGE = "http://127.0.0.1:4110";
const GAME_SERVER_PORT = 4111;

interface DemoOptions {
  readonly gameId: string;
  /** The package of the client, with a configuration of Vite that names its port. */
  readonly directory: string;
  /** The file that runs the module of the game. */
  readonly workerEntry: string;
}

/** Runs one game on this computer: its client, a Game Server with only its module, and a page around it. Everything ends with this process. */
// [impl:game-server/fr-019#1]
export async function runDemo({ gameId, directory, workerEntry }: DemoOptions): Promise<void> {
  const logger = pino({ level: "warn" });
  const server = await startDemoServer({
    host: HOST,
    port: GAME_SERVER_PORT,
    platformOrigins: [PAGE],
    games: [gameId],
    workerEntry,
    logger,
  });
  // Vite hands variables with this prefix to the browser.
  process.env["VITE_TRUSTED_HOST_ORIGINS"] = PAGE;
  const client = await startClient(directory);
  process.env["VITE_GAME_ID"] = gameId;
  process.env["VITE_GAME_URL"] = `http://${HOST}:${client.config.server.port}/`;
  process.env["VITE_GAME_SERVER_URL"] = `ws://${HOST}:${server.port}`;
  await startClient(fileURLToPath(new URL("..", import.meta.url)));
  console.info(`Play ${gameId} at ${PAGE}`);
}

async function startClient(root: string): Promise<ViteDevServer> {
  const server = await createServer({ root, server: { host: HOST }, logLevel: "warn" });
  return server.listen();
}

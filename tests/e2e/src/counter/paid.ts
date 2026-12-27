import { readFile } from "node:fs/promises";

import { runGameServer } from "@knit-arcade/game-server/run";

import { GAME_SERVER_CREDENTIAL, INTERNAL_API, PLAY, TICKET_KEYS_FILE, WEB } from "../addresses.ts";
import { serveCounterClient, WORKER } from "./client.ts";
import { PAID_COUNTERS } from "./games.ts";

// The client of the counter game and a Game Server that reports to the platform of the tests.
await serveCounterClient();
const { port } = new URL(PLAY);
Object.assign(process.env, {
  GAME_SERVER_PORT: port,
  PLATFORM_ORIGINS: WEB,
  INTERNAL_API_URL: INTERNAL_API,
  GAME_SERVER_CREDENTIAL,
  TICKET_PUBLIC_KEYS: await readFile(TICKET_KEYS_FILE, "utf8"),
  LOG_LEVEL: "warn",
});
await runGameServer(PAID_COUNTERS, WORKER);
while (!(await isReady())) await new Promise((resolve) => setTimeout(resolve, 100));
console.info("The counter game is ready");

async function isReady(): Promise<boolean> {
  const { ok } = await fetch(`http://localhost:${port}/health/ready`);
  return ok;
}

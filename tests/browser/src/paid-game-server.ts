import { readFile } from "node:fs/promises";

import { runGameServer } from "@knit-arcade/game-server/run";

import { GAME_SERVER_CREDENTIAL, INTERNAL_API, PLAY, TICKET_KEYS_FILE, WEB } from "./addresses.ts";

/** Runs a Game Server that reports to the platform of the tests, and waits until it is ready. */
export async function runPaidGameServer(games: readonly string[], worker: string): Promise<void> {
  const { port } = new URL(PLAY);
  Object.assign(process.env, {
    GAME_SERVER_PORT: port,
    PLATFORM_ORIGINS: WEB,
    INTERNAL_API_URL: INTERNAL_API,
    GAME_SERVER_CREDENTIAL,
    TICKET_PUBLIC_KEYS: await readFile(TICKET_KEYS_FILE, "utf8"),
    LOG_LEVEL: "warn",
  });
  await runGameServer(games, worker);
  const isReady = async (): Promise<boolean> => {
    const { ok } = await fetch(`http://localhost:${port}/health/ready`);
    return ok;
  };
  while (!(await isReady())) await new Promise((resolve) => setTimeout(resolve, 100));
}

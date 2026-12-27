import { fileURLToPath } from "node:url";

import { createServer } from "vite";

import { WEB } from "../addresses.ts";

export const WORKER = fileURLToPath(new URL("./worker.ts", import.meta.url));

/** Serves the client of the counter game for the page of the platform. */
export async function serveCounterClient(): Promise<void> {
  process.env["VITE_TRUSTED_HOST_ORIGINS"] = WEB;
  const client = await createServer({
    root: fileURLToPath(new URL("../../../counter-game/", import.meta.url)),
    server: { host: "localhost" },
    logLevel: "warn",
  });
  await client.listen();
}

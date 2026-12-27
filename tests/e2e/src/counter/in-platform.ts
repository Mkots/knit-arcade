import { fileURLToPath } from "node:url";

import { startDemoServer } from "@knit-arcade/game-server/demo";
import { pino } from "pino";
import { createServer } from "vite";

import { PLAY, WEB } from "../addresses.ts";

// The client of the counter game and a real Game Server, for the page of the platform.
process.env["VITE_TRUSTED_HOST_ORIGINS"] = WEB;
const client = await createServer({
  root: fileURLToPath(new URL("../../../counter-game/", import.meta.url)),
  server: { host: "localhost" },
  logLevel: "warn",
});
await client.listen();
await startDemoServer({
  host: "localhost",
  port: Number(new URL(PLAY).port),
  platformOrigins: [WEB],
  games: ["counter"],
  workerEntry: fileURLToPath(new URL("./worker.ts", import.meta.url)),
  logger: pino({ level: "warn" }),
});
console.info("The counter game is ready");

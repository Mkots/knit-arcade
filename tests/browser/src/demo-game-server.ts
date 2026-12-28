import { fileURLToPath } from "node:url";

import { startDemoServer } from "@knit-arcade/game-server/demo";
import { pino } from "pino";

import { PLAY, WEB } from "./addresses.ts";

// A real Game Server with the rules of the named games, for the page of the platform.
await startDemoServer({
  host: "localhost",
  port: Number(new URL(PLAY).port),
  platformOrigins: [WEB],
  games: process.argv.slice(2),
  workerEntry: fileURLToPath(new URL("../../../apps/game-server/src/worker.ts", import.meta.url)),
  logger: pino({ level: "warn" }),
});
console.info("The Game Server is ready");

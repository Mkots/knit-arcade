import { startDemoServer } from "@knit-arcade/game-server/demo";
import { pino } from "pino";

import { PLAY, WEB } from "../addresses.ts";
import { serveCounterClient, WORKER } from "./client.ts";

// The client of the counter game and a real Game Server, for the page of the platform.
await serveCounterClient();
await startDemoServer({
  host: "localhost",
  port: Number(new URL(PLAY).port),
  platformOrigins: [WEB],
  games: ["counter"],
  workerEntry: WORKER,
  logger: pino({ level: "warn" }),
});
console.info("The counter game is ready");

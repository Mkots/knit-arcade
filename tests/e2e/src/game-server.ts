import { fileURLToPath } from "node:url";

import { startDemoServer } from "@knit-arcade/game-server/demo";
import { pino } from "pino";

import { PLAY, WEB } from "./addresses.ts";

const [gameId] = process.argv.slice(2);
if (gameId === undefined) throw new Error("Name the game");

// A real Game Server with the rules of this game, for the page of the platform.
await startDemoServer({
  host: "localhost",
  port: Number(new URL(PLAY).port),
  platformOrigins: [WEB],
  games: [gameId],
  workerEntry: fileURLToPath(new URL("../../../apps/game-server/src/worker.ts", import.meta.url)),
  logger: pino({ level: "warn" }),
});
console.info("The Game Server is ready");

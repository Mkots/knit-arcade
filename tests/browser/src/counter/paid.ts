import { runPaidGameServer } from "../paid-game-server.ts";
import { serveCounterClient, WORKER } from "./client.ts";
import { PAID_COUNTERS } from "./games.ts";

// The client of the counter game and a Game Server that reports to the platform of the tests.
await serveCounterClient();
await runPaidGameServer(PAID_COUNTERS, WORKER);
console.info("The counter game is ready");

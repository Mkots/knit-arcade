import { runPaidGameServer } from "../paid-game-server.ts";
import { serveCounterClient, WORKER } from "./client.ts";

// The client of the counter game and a Game Server that reports to the platform of the tests.
await serveCounterClient();
await runPaidGameServer(["paid-counter-desktop", "paid-counter-phone"], WORKER);
console.info("The counter game is ready");

import { fileURLToPath } from "node:url";

import { runGameServer } from "@knit-arcade/game-server/run";

import { GAMES } from "./games.ts";

// Like the entry of the Game Server, with a tiny game in the place of each real one.
const workerEntry = new URL(import.meta.url.replace(/server(\.\w+)$/, "worker$1"));
await runGameServer(GAMES, fileURLToPath(workerEntry));

import { games } from "@knit-arcade/game-server/registry";
import { startWorker } from "@knit-arcade/game-server/worker";

await startWorker(games);

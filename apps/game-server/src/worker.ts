import { games } from "./registry.ts";
import { startWorker } from "./worker-process.ts";

await startWorker(games);

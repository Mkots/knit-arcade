import { fileURLToPath } from "node:url";

import { games } from "./registry.ts";
import { runGameServer } from "./run.ts";

// The build puts both files side by side, with the ending of this one.
const workerEntry = new URL(import.meta.url.replace(/main(\.\w+)$/, "worker$1"));
await runGameServer(Object.keys(games), fileURLToPath(workerEntry));

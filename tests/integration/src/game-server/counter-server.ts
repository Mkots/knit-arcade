import { fileURLToPath } from "node:url";

import { runGameServer } from "@knit-arcade/game-server/run";

await runGameServer(
  ["counter", "other-counter"],
  fileURLToPath(new URL("./counter-worker.ts", import.meta.url)),
);

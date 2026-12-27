import { fileURLToPath } from "node:url";

import { runPaidGameServer } from "../paid-game-server.ts";

// A Game Server with the real rules of the named games.
await runPaidGameServer(
  process.argv.slice(2),
  fileURLToPath(new URL("./worker.ts", import.meta.url)),
);
console.info("The Game Server is ready");

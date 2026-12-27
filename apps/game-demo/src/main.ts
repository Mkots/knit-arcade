import { fileURLToPath } from "node:url";

import { runDemo } from "./run.ts";

const [gameId] = process.argv.slice(2);
if (gameId === undefined || !/^[a-z][a-z\d-]*$/.test(gameId)) {
  throw new Error("Name the game, such as memory-grid");
}
await runDemo({
  gameId,
  directory: fileURLToPath(new URL(`../../../games/${gameId}/`, import.meta.url)),
  workerEntry: fileURLToPath(new URL("./worker.ts", import.meta.url)),
});

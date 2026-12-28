import { fileURLToPath } from "node:url";

import { runDemo } from "@knit-arcade/game-demo/run";

// The command `demo` of a game, for the game of the tests, which is not in the list of games.
await runDemo({
  gameId: "counter",
  directory: fileURLToPath(new URL("../../../counter-game/", import.meta.url)),
  workerEntry: fileURLToPath(new URL("./worker.ts", import.meta.url)),
});

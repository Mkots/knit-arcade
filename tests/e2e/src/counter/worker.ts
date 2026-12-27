import { startWorker } from "@knit-arcade/game-server/worker";

import { PAID_COUNTERS } from "./games.ts";

const loadCounter = async () => (await import("@knit-arcade/counter-game")).default;

/** The same rules for a game of the catalog, which every device of the tests registers for itself. */
const loadAs = (gameId: string) => async () => ({
  default: { ...(await loadCounter()), gameId },
});

await startWorker(
  Object.fromEntries(["counter", ...PAID_COUNTERS].map((gameId) => [gameId, loadAs(gameId)])),
);

import { startWorker } from "@knit-arcade/game-server/worker";

const loadCounter = async () => (await import("@knit-arcade/counter-game")).default;

/** The same rules for a game of the catalog, which every device of the tests registers for itself. */
const loadAs = (gameId: string) => async () => ({
  default: { ...(await loadCounter()), gameId },
});

await startWorker({
  counter: loadAs("counter"),
  "paid-counter-desktop": loadAs("paid-counter-desktop"),
  "paid-counter-phone": loadAs("paid-counter-phone"),
});

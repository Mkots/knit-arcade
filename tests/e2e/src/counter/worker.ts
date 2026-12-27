import { startWorker } from "@knit-arcade/game-server/worker";

const loadCounter = () => import("@knit-arcade/counter-game");

await startWorker({
  counter: loadCounter,
  // Registered in the catalog, once for each device of the tests.
  "paid-counter-desktop": loadCounter,
  "paid-counter-phone": loadCounter,
});

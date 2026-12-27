import { startWorker } from "@knit-arcade/game-server/worker";

await startWorker({ counter: () => import("@knit-arcade/counter-game") });

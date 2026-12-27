import { startWorker } from "@knit-arcade/game-server/worker";

// Two games with the same rules. A test lets one of them fail and watches the other one.
await startWorker({
  counter: () => import("@knit-arcade/counter-game"),
  "other-counter": async () => {
    const { default: counterGame } = await import("@knit-arcade/counter-game");
    return { default: { ...counterGame, gameId: "other-counter" } };
  },
});

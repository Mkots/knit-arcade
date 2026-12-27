import { startWorker } from "@knit-arcade/game-server/worker";

import { GAMES } from "./games.ts";

const load = async (gameId: string) => {
  const { default: counterGame } = await import("@knit-arcade/counter-game");
  return { default: { ...counterGame, gameId } };
};
await startWorker(Object.fromEntries(GAMES.map((gameId) => [gameId, () => load(gameId)])));

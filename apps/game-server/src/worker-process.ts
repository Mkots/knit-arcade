import { moduleHeadSchema } from "@knit-arcade/game-module";

import { systemClock } from "./clock.ts";
import type { GameRegistry } from "./registry.ts";
import { type FromWorker, toWorkerSchema } from "./worker-messages.ts";
import { createWorkerRuntime } from "./worker-runtime.ts";

/** Runs one module in this process, which the supervisor has started with the identifier of the game as argument. */
export async function startWorker(games: GameRegistry): Promise<void> {
  const gameId = process.argv[2] ?? "";
  const { default: module } = (await games[gameId]?.()) ?? {};
  if (module === undefined) throw new Error(`There is no module for the game ${gameId}`);
  const { gameId: ownId, version } = moduleHeadSchema.parse(module);
  if (ownId !== gameId) throw new Error(`The module of ${gameId} says that it is ${ownId}`);

  const handle = createWorkerRuntime({ module, clock: systemClock, send });
  process.on("message", (message) => handle(toWorkerSchema.parse(message)));
  // The server is gone, so nobody can end this process any more.
  process.on("disconnect", () => process.exit());
  send({ type: "ready", version });
}

function send(message: FromWorker): void {
  // Without the server, `disconnect` ends this process, so an error here has nobody to tell.
  process.send?.(message, undefined, undefined, () => undefined);
}

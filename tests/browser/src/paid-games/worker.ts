import type { AnyGameModule } from "@knit-arcade/game-module";
import { games } from "@knit-arcade/game-server/registry";
import { startWorker } from "@knit-arcade/game-server/worker";

import { PAID_GAMES, paidIdOf } from "./games.ts";

/** The real rules for a game of the catalog, which every device of the tests registers for itself. */
const loadAs = (gameId: string, original: string) => async () => {
  const load = games[original];
  if (load === undefined) throw new Error(`There is no game ${original}`);
  const { default: rules }: { default: AnyGameModule } = await load();
  return { default: { ...rules, gameId } };
};

await startWorker(
  Object.fromEntries(
    PAID_GAMES.flatMap((game) =>
      ["desktop", "phone"].map((device) => {
        const id = paidIdOf(game, device);
        return [id, loadAs(id, game)];
      }),
    ),
  ),
);

import type { GameDocument } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { Refusal } from "../../refusal.ts";

/** What the catalog says about games that players know. An unknown one is missing. */
export type GameTitles = (
  tx: Transaction,
  gameIds: readonly string[],
) => Promise<
  ReadonlyMap<
    string,
    {
      readonly title: GameDocument["title"];
      readonly state: "published" | "hidden" | "retired";
      readonly capabilities: readonly string[];
    }
  >
>;

/** Refuses a game that may not save. Its documents stay as they are. */
// [impl:game-storage/fr-008#1]
export async function requireSavingGame(
  tx: Transaction,
  gameTitles: GameTitles,
  gameId: string,
): Promise<void> {
  const game = (await gameTitles(tx, [gameId])).get(gameId);
  if (game === undefined || game.state === "retired" || !game.capabilities.includes("storage")) {
    throw unknownGame();
  }
}

export function unknownGame(): Refusal {
  return new Refusal(404, "not_found", "There is no such game with saved documents");
}

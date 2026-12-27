import type { Transaction } from "@knit-arcade/database";

import { unknownGame } from "./games.ts";
import type { SaveDependencies } from "./save.ts";

/** Deletes a document for good. Its revision stays and rises, so that an open game cannot bring the document back. */
export async function deleteDocument(
  tx: Transaction,
  {
    gameTitles,
    requireActiveAccount,
  }: Pick<SaveDependencies, "gameTitles" | "requireActiveAccount">,
  { accountId, gameId }: { readonly accountId: string; readonly gameId: string },
): Promise<void> {
  await requireActiveAccount(tx, accountId);
  if (!(await gameTitles(tx, [gameId])).has(gameId)) throw unknownGame();
  await tx
    .updateTable("platform.saved_game")
    .set((row) => ({
      revision: row("revision", "+", 1),
      format_version: null,
      content: null,
      saved_at: null,
    }))
    .where("account_id", "=", accountId)
    .where("game_id", "=", gameId)
    .where("content", "is not", null)
    .execute();
}

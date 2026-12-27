import type { Database } from "@knit-arcade/database";

import type { Player } from "../../environment.ts";
import { lockRow } from "./accounts.ts";
import { endAllSessions, endSession } from "./sign-in-sessions.ts";

/** Ends the session of this browser, or all of the account. A guest has none, which is what was asked for. */
// [impl:player-identity/fr-009#1]
export async function signOut(
  database: Database,
  player: Player | undefined,
  everywhere: boolean,
): Promise<void> {
  if (player === undefined) return;
  if (!everywhere) {
    await endSession(database, player.tokenHash);
    return;
  }
  await database.transaction().execute(async (tx) => {
    // A sign-in that is about to commit is either before this lock and ends here, or after it and begins anew.
    await lockRow(tx, player.accountId);
    await endAllSessions(tx, player.accountId);
  });
}

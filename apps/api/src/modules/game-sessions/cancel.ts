import { Refusal } from "../../refusal.ts";
import type { Dependencies } from "./dependencies.ts";
import { logRefund } from "./observe.ts";
import { refund } from "./refund.ts";
import { lockOwnSession, type OwnedOperation } from "./sessions.ts";

/** Returns the stake of a session that has not started yet. */
// [impl:game-sessions/fr-009#1]
export async function cancelSession(
  dependencies: Dependencies,
  { accountId, id, key }: OwnedOperation,
): Promise<{ readonly replayed: boolean }> {
  const { database, accounts, clock, wake, logger } = dependencies;
  const outcome = await database.transaction().execute(async (tx) => {
    await accounts.requireActiveAccount(tx, accountId);
    const session = await lockOwnSession(tx, { accountId, id });
    if (session.cancel_key === key) return { status: "replayed" } as const;
    if (session.state !== "charged") {
      throw new Refusal(409, "not_cancellable", "The session has started or ended");
    }
    const cause = { reason: "player_cancelled", now: clock(), cancelKey: key } as const;
    return refund(tx, dependencies, session, cause);
  });
  if (outcome.status === "replayed") return { replayed: true };
  wake();
  logRefund(logger, outcome);
  return { replayed: false };
}

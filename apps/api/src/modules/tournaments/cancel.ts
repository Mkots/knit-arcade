import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import { unavailable } from "../../refusal.ts";
import type { AdminOperations } from "../administration/index.ts";
import type { TournamentsOptions } from "./dependencies.ts";
import { type LockedEntry, lockAccounts, returnEntries } from "./return-entries.ts";
import { lockTournament, readEntries, type TournamentRow } from "./tables.ts";

const MAX_ROUNDS = 5;

type CancelOptions = Pick<TournamentsOptions, "accounts" | "clock" | "logger" | "wallet">;

/**
 * Cancels a tournament for an administrator, in the transaction of the command. Sessions stay as they are: the open ones are settled
 * like any other. The reason of the administrator is only in the audit of the command.
 */
// [impl:tournaments/fr-017#1]
export function createCancelTournament({
  accounts,
  clock,
  logger,
  wallet,
}: CancelOptions): AdminOperations["cancelTournament"] {
  return async (tx, { tournamentId }) => {
    const locked = await lockEverything(tx, accounts, tournamentId);
    if (locked === undefined) return { status: "refused", code: "not_found" };
    const { tournament, entries } = locked;
    if (tournament.state === "finalized" || tournament.state === "cancelled") {
      return { status: "refused", code: "tournament_is_over" };
    }
    const cancellation = { tournamentId, reason: "administrator", entries, now: clock() } as const;
    const returnedEntries = await returnEntries(tx, wallet, cancellation);
    logger.info({ tournamentId, participants: entries.length }, "tournament cancelled");
    return { status: "done", returnedEntries };
  };
}

/**
 * Accounts come before the tournament in the order of the locks, but only the lock of the tournament keeps new entries away. So
 * whoever finds a new one after it gives all locks back and starts again.
 */
async function lockEverything(
  tx: Transaction,
  accounts: CancelOptions["accounts"],
  tournamentId: string,
): Promise<{ readonly tournament: TournamentRow; readonly entries: LockedEntry[] } | undefined> {
  await sql`savepoint entries`.execute(tx);
  /* oxlint-disable eslint/no-await-in-loop -- one round after the other */
  for (let round = 1; round <= MAX_ROUNDS; round += 1) {
    const entries = await lockAccounts(tx, accounts, await readEntries(tx, tournamentId));
    const tournament = await lockTournament(tx, tournamentId, "update");
    if (tournament === undefined) return undefined;
    // Entries are never removed, so the number says whether there is a new one.
    if ((await readEntries(tx, tournamentId)).length === entries.length) {
      return { tournament, entries };
    }
    await sql`rollback to savepoint entries`.execute(tx);
  }
  /* oxlint-enable eslint/no-await-in-loop */
  // Nothing is recorded under the key of the command, so its repetition starts anew.
  throw unavailable();
}

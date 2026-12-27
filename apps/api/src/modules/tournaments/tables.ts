import {
  type Tournament,
  type TournamentDocument,
  tournamentDocumentSchema,
  tournamentSchema,
} from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import type { z } from "zod";

import type { Attempt, Entrant } from "./ranking.ts";
import { storedStateSchema, type Window } from "./state.ts";

/** The account in the ledger that holds the entries has the identifier of the tournament. */
export interface TournamentRow extends Window {
  readonly id: string;
  readonly state: z.infer<typeof storedStateSchema>;
  readonly cancelReason: Tournament["cancelReason"];
  readonly entryBeads: number;
  readonly document: TournamentDocument;
}

/** All tournaments, in the form of the module. */
export const selectTournaments = (tx: Database) =>
  tx
    .selectFrom("platform.tournament")
    .select(["id", "state", "cancel_reason", "entry_beads", "starts_at", "ends_at", "definition"]);

type StoredTournament = Awaited<
  ReturnType<ReturnType<typeof selectTournaments>["executeTakeFirstOrThrow"]>
>;

export const readTournament = (row: StoredTournament): TournamentRow => ({
  id: row.id,
  state: storedStateSchema.parse(row.state),
  cancelReason: tournamentSchema.shape.cancelReason.parse(row.cancel_reason),
  entryBeads: row.entry_beads,
  startsAt: row.starts_at,
  endsAt: row.ends_at,
  document: tournamentDocumentSchema.parse(row.definition),
});

/**
 * Locks a tournament until the transaction ends. Entries and starts of attempts share it, so that they never wait for each other,
 * but for whatever changes the tournament.
 */
export async function lockTournament(
  tx: Transaction,
  tournamentId: string,
  lock: "share" | "update",
): Promise<TournamentRow | undefined> {
  const query = selectTournaments(tx).where("id", "=", tournamentId);
  const row = await (lock === "share" ? query.forShare() : query.forUpdate()).executeTakeFirst();
  return row && readTournament(row);
}

export interface PaidEntry extends Entrant {
  readonly paidBeads: number;
}

/** Everybody who paid, in the order in which accounts and wallets are locked. */
export async function readEntries(tx: Database, tournamentId: string): Promise<PaidEntry[]> {
  const rows = await tx
    .selectFrom("platform.tournament_entry")
    .select(["id", "account_id", "entered_at", "paid_beads"])
    .where("tournament_id", "=", tournamentId)
    .orderBy("account_id")
    .execute();
  return rows.map((row) => ({
    entryId: row.id,
    accountId: row.account_id,
    enteredAt: row.entered_at,
    paidBeads: row.paid_beads,
  }));
}

/** The attempts that count, of all participants or of one. */
export async function readAttempts(
  tx: Database,
  tournamentId: string,
  accountId?: string,
): Promise<Attempt[]> {
  let query = tx
    .selectFrom("platform.tournament_attempt")
    .select(["account_id as accountId", "performance", "charged_at as chargedAt"])
    .where("tournament_id", "=", tournamentId);
  if (accountId !== undefined) query = query.where("account_id", "=", accountId);
  return query.execute();
}

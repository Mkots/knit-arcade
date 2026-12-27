import { randomUUIDv7 } from "node:crypto";

import { SESSIONS_BEFORE_ENTRY, type TournamentEntry } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { isPartOpen } from "../../part-state.ts";
import { Refusal } from "../../refusal.ts";
import type { TournamentsOptions } from "./dependencies.ts";
import { isWithin } from "./state.ts";
import { lockTournament, type TournamentRow } from "./tables.ts";

type EntryDependencies = Pick<
  TournamentsOptions,
  "accounts" | "clock" | "requirePartOpen" | "sessions" | "wallet"
>;

interface EntryOrder {
  readonly accountId: string;
  readonly tournamentId: string;
  /** The key of one intent of the player. */
  readonly operationKey: string;
  /** What the player saw. */
  readonly confirmedBeads: number;
}

type Entered = TournamentEntry & { readonly replayed: boolean };

/**
 * Sells the one entry of a player into the pool, in the transaction of the caller. Everything that is refused is thrown, so nothing
 * of it stays. Two tabs of one player wait for each other at the account.
 */
// [impl:tournaments/fr-005#1]
export async function enterTournament(
  tx: Transaction,
  dependencies: EntryDependencies,
  order: EntryOrder,
): Promise<Entered> {
  const { accounts, clock, wallet } = dependencies;
  const { accountId, tournamentId, operationKey, confirmedBeads } = order;
  await accounts.requireActiveAccount(tx, accountId);
  const earlier = await findEntry(tx, order);
  if (earlier !== undefined) {
    const { beads } = await wallet.balances(tx, accountId);
    return { ...describeEntry(tournamentId, earlier), balanceBeads: beads, replayed: true };
  }

  // The closing and a new definition wait until this transaction ends.
  const tournament = await lockTournament(tx, tournamentId, "share");
  if (tournament === undefined) throw notFound();
  // Read after the lock, so that nobody who waited gets in after the end.
  const now = clock();
  const obstacle = await findObstacle(tx, dependencies, { tournament, accountId, now });
  if (obstacle !== undefined) throw obstacle;
  const { entryBeads } = tournament;
  if (confirmedBeads !== entryBeads) {
    throw new Refusal(409, "price_changed", "The entry has another price now");
  }

  await tx
    .insertInto("platform.tournament_entry")
    .values({
      id: randomUUIDv7(),
      tournament_id: tournamentId,
      account_id: accountId,
      paid_beads: entryBeads,
      entered_at: now,
      operation_key: operationKey,
    })
    .execute();
  const { balancesAfter } = await wallet.post(tx, {
    key: `tournament:${tournamentId}:entry:${accountId}`,
    kind: "tournament_entry",
    reference: { type: "tournament", id: tournamentId },
    postings: [
      { side: "player", accountId, currency: "beads", amount: -entryBeads },
      { side: "escrow", tournamentId, currency: "beads", amount: entryBeads },
    ],
  });
  if (balancesAfter.beads === undefined) throw new Error("An entry did not change the balance");
  const entry = { paidBeads: entryBeads, enteredAt: now };
  return {
    ...describeEntry(tournamentId, entry),
    balanceBeads: balancesAfter.beads,
    replayed: false,
  };
}

export const notFound = (): Refusal => new Refusal(404, "not_found", "There is no such tournament");

interface PaidEntry {
  readonly paidBeads: number;
  readonly enteredAt: Date;
}

const describeEntry = (tournamentId: string, { paidBeads, enteredAt }: PaidEntry) => ({
  tournamentId,
  enteredAt: enteredAt.toISOString(),
  paidBeads,
});

/** The entry that this player already has, whatever its key was. Refuses if the key belongs to something else. */
async function findEntry(
  tx: Transaction,
  { accountId, tournamentId, operationKey, confirmedBeads }: EntryOrder,
): Promise<PaidEntry | undefined> {
  const rows = await tx
    .selectFrom("platform.tournament_entry")
    .select([
      "tournament_id as tournamentId",
      "operation_key as operationKey",
      "paid_beads as paidBeads",
      "entered_at as enteredAt",
    ])
    .where("account_id", "=", accountId)
    .where((entry) =>
      entry.or([
        entry("tournament_id", "=", tournamentId),
        entry("operation_key", "=", operationKey),
      ]),
    )
    .execute();
  const sameKey = rows.find((row) => row.operationKey === operationKey);
  if (
    sameKey !== undefined &&
    (sameKey.tournamentId !== tournamentId || sameKey.paidBeads !== confirmedBeads)
  ) {
    throw new Refusal(409, "idempotency_conflict", "The key was used with other content");
  }
  return rows.find((row) => row.tournamentId === tournamentId);
}

/** Why a player without an entry may not enter now, if there is a reason besides the price. The page asks for the same. */
// [impl:tournaments/fr-004#1]
export async function findObstacle(
  tx: Transaction,
  { requirePartOpen, sessions }: Pick<EntryDependencies, "requirePartOpen" | "sessions">,
  {
    tournament,
    accountId,
    now,
  }: {
    readonly tournament: Pick<TournamentRow, "state" | "startsAt" | "endsAt">;
    readonly accountId: string;
    readonly now: Date;
  },
): Promise<Refusal | undefined> {
  if (!(await isPartOpen(() => requirePartOpen(tx, "tournament_entries")))) {
    return new Refusal(503, "part_closed", "This part of the arcade is switched off");
  }
  if (tournament.state !== "open" || !isWithin(tournament, now)) {
    return new Refusal(409, "tournament_not_running", "The tournament is not running");
  }
  const missingSessions =
    SESSIONS_BEFORE_ENTRY - (await sessions.settledSessionCount(tx, accountId));
  if (missingSessions <= 0) return undefined;
  const message = `${SESSIONS_BEFORE_ENTRY} settled paid sessions are required`;
  return new Refusal(409, "not_enough_sessions", message, { details: { missingSessions } });
}

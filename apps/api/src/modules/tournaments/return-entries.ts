import type { Tournament } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { TournamentsOptions } from "./dependencies.ts";
import type { PaidEntry } from "./tables.ts";

type AccountState = Awaited<ReturnType<TournamentsOptions["accounts"]["lockAccount"]>>;

/** An entry whose account is locked, with the state that cannot change any more in this transaction. */
export type LockedEntry = PaidEntry & { readonly account: AccountState };

/** Locks the accounts in the order of the entries, which is that of the identifiers. */
export async function lockAccounts(
  tx: Transaction,
  { lockAccount }: Pick<TournamentsOptions["accounts"], "lockAccount">,
  entries: readonly PaidEntry[],
): Promise<LockedEntry[]> {
  const locked: LockedEntry[] = [];
  for (const entry of entries) {
    // The common order keeps two operations from waiting for each other.
    // oxlint-disable-next-line eslint/no-await-in-loop
    locked.push({ ...entry, account: await lockAccount(tx, entry.accountId) });
  }
  return locked;
}

interface Cancellation {
  readonly tournamentId: string;
  readonly reason: NonNullable<Tournament["cancelReason"]>;
  readonly entries: readonly LockedEntry[];
  readonly now: Date;
}

/**
 * Cancels a tournament and returns every entry, together. The caller has locked the accounts and then the tournament. The entry of a
 * deleted account belongs to nobody any more, so it leaves the circulation. Returns how many players got theirs back.
 */
// [impl:tournaments/fr-016#1]
export async function returnEntries(
  tx: Transaction,
  { lockWallets, post }: Pick<TournamentsOptions["wallet"], "lockWallets" | "post">,
  { tournamentId, reason, entries, now }: Cancellation,
): Promise<number> {
  const owned = entries.filter(({ account }) => account !== "closed");
  await lockWallets(
    tx,
    owned.map(({ accountId }) => accountId),
  );
  for (const { entryId, accountId, paidBeads, account } of entries) {
    const isClosed = account === "closed";
    // One transaction has one connection.
    // oxlint-disable-next-line eslint/no-await-in-loop
    await post(tx, {
      // The same for both ways, so an entry can leave the pool only once.
      key: `tournament:${tournamentId}:refund:${entryId}`,
      kind: isClosed ? "escrow_forfeit" : "tournament_refund",
      reference: { type: "tournament", id: tournamentId },
      postings: [
        { side: "escrow", tournamentId, currency: "beads", amount: -paidBeads },
        {
          ...(isClosed ? { side: "sink" } : { side: "player", accountId }),
          currency: "beads",
          amount: paidBeads,
        },
      ],
    });
  }
  await tx
    .updateTable("platform.tournament")
    .set({ state: "cancelled", cancel_reason: reason, closed_at: now })
    .where("id", "=", tournamentId)
    .execute();
  return owned.length;
}

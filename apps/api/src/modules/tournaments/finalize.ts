import { MIN_RANKED, type TournamentFinalized } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { TournamentsOptions } from "./dependencies.ts";
import { dividePool } from "./prizes.ts";
import { type Placed, rankEntrants } from "./ranking.ts";
import { type LockedEntry, lockAccounts, returnEntries } from "./return-entries.ts";
import { lockTournament, readAttempts, readEntries, type TournamentRow } from "./tables.ts";

export type FinalizeOptions = Pick<
  TournamentsOptions,
  "accounts" | "clock" | "database" | "publish" | "wallet"
>;

/** What the log says about the end of a tournament. */
interface Conclusion {
  readonly state: "finalized" | "cancelled";
  readonly participants: number;
  readonly pool: number;
}

/**
 * Ends a tournament in which nothing is open any more, in one transaction with everything that it is worth. Nothing happens if it has
 * ended already. If the process stops, nothing of it stays, and the next run does it completely.
 */
export async function concludeTournament(
  { accounts, clock, database, publish, wallet }: FinalizeOptions,
  tournamentId: string,
): Promise<Conclusion | undefined> {
  return database.transaction().execute(async (tx) => {
    // There are no new entries after the closing has begun.
    const entries = await lockAccounts(tx, accounts, await readEntries(tx, tournamentId));
    const tournament = await lockTournament(tx, tournamentId, "update");
    if (tournament?.state !== "closing") return undefined;
    const now = clock();
    const pool = entries.reduce((sum, { paidBeads }) => sum + paidBeads, 0);
    const placed = rankEntrants(chooseEligible(entries), await readAttempts(tx, tournamentId));
    if (placed.length < MIN_RANKED) {
      const reason = "too_few_participants";
      await returnEntries(tx, wallet, { tournamentId, reason, entries, now });
      return { state: "cancelled", participants: entries.length, pool };
    }
    await payPrizes(tx, wallet, { tournamentId, placed, pool, now });
    await publish(tx, describeEvent(tournament, entries, placed));
    return { state: "finalized", participants: entries.length, pool };
  });
}

/** A blocked or deleted participant gets no place. The entry stays in the pool, and the next ones move up. */
// [impl:tournaments/fr-013#1]
const chooseEligible = (entries: readonly LockedEntry[]): LockedEntry[] =>
  entries.filter(({ account }) => account === "active");

interface FinalPlaces {
  readonly tournamentId: string;
  readonly placed: readonly Placed[];
  readonly pool: number;
  readonly now: Date;
}

/** Writes places, prizes and the final state. The keys of the places and of the prizes exist once, whoever tries again. */
// [impl:tournaments/fr-015#1]
async function payPrizes(
  tx: Transaction,
  { lockWallets, post }: FinalizeOptions["wallet"],
  { tournamentId, placed, pool, now }: FinalPlaces,
): Promise<void> {
  const prizes = dividePool(pool);
  const results = placed.map((one) => ({ ...one, prize: prizes[one.place - 1] ?? 0 }));
  await tx
    .insertInto("platform.tournament_result")
    .values(
      results.map(({ accountId, place, score, attempts, prize }) => ({
        tournament_id: tournamentId,
        account_id: accountId,
        place,
        score,
        attempts,
        prize_beads: prize,
      })),
    )
    .execute();
  const winners = results
    .filter(({ prize }) => prize > 0)
    .toSorted((one, other) => (one.accountId < other.accountId ? -1 : 1));
  await lockWallets(
    tx,
    winners.map(({ accountId }) => accountId),
  );
  for (const { accountId, place, prize } of winners) {
    // One transaction has one connection.
    // oxlint-disable-next-line eslint/no-await-in-loop
    await post(tx, {
      key: `tournament:${tournamentId}:prize:${place}`,
      kind: "tournament_prize",
      reference: { type: "tournament", id: tournamentId },
      postings: [
        { side: "escrow", tournamentId, currency: "beads", amount: -prize },
        { side: "player", accountId, currency: "beads", amount: prize },
      ],
    });
  }
  await tx
    .updateTable("platform.tournament")
    .set({ state: "finalized", closed_at: now })
    .where("id", "=", tournamentId)
    .execute();
}

/** XP and stitches follow from it, in the season of the last instant of the window, however late it is written. */
// [impl:tournaments/fr-018#1]
function describeEvent(
  { id, endsAt, document }: TournamentRow,
  entries: readonly LockedEntry[],
  placed: readonly Placed[],
) {
  const payload: TournamentFinalized = {
    tournamentId: id,
    name: document.name,
    games: document.gameIds,
    endedAt: endsAt.toISOString(),
    participants: placed.length,
    ranked: placed.map(({ accountId, place, score }) => ({ accountId, place, score })),
    entries: entries.map(({ accountId, entryId, paidBeads }) => ({
      accountId,
      entryId,
      amount: paidBeads,
    })),
  };
  return {
    name: "tournament.finalized",
    version: 1,
    occurredAt: new Date(endsAt.getTime() - 1),
    accountId: null,
    payload,
  };
}

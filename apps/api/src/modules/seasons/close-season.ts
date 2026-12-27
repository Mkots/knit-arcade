import type { SeasonFinalized } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";

import type { Publish } from "../outbox/index.ts";
import { boundsOf, seasonAfter } from "./calendar.ts";
import { limitWaiting, takeClosingLock } from "./closing-lock.ts";
import type { SeasonOrder, SeasonStanding, SeasonStandings } from "./conditions.ts";
import { isFinalized } from "./results.ts";

const PAGE_SIZE = 1000;

export interface CloseOptions {
  readonly database: Database;
  readonly clock: () => Date;
  readonly standings: SeasonStandings;
  readonly order: SeasonOrder;
  readonly blockedAccounts: (tx: Transaction, instant: Date) => Promise<readonly string[]>;
  readonly publish: Publish;
}

interface PlacedPlayer extends Pick<SeasonStanding, "accountId" | "level" | "xp"> {
  /** `null` for an account that is blocked. */
  readonly place: number | null;
}

/**
 * Finalizes a season in which nothing is open any more, and returns the number of its results. Everything takes effect with one commit, so a
 * stop at any point leaves nothing behind. Returns nothing if the season is final already.
 */
// [impl:seasons/fr-009#1]
export function closeSeason(options: CloseOptions, seasonId: string): Promise<number | undefined> {
  const { database, clock, standings, order, blockedAccounts, publish } = options;
  return database.transaction().execute(async (tx) => {
    await limitWaiting(tx);
    await takeClosingLock(tx);
    if (await isFinalized(tx, seasonId)) return undefined;
    // Nobody can be deleted from here on, so all pages belong together.
    const players = await readAll(tx, standings, seasonId);
    const blocked = new Set(await blockedAccounts(tx, clock()));
    const results = placePlayers(players, order, blocked);
    await storeResults(tx, seasonId, results);
    const finalizedAt = clock();
    // Waits for the grants that count with a provisional multiplier. Who corrects them afterwards finds all of them.
    await tx
      .updateTable("platform.season")
      .set({ finalized_at: finalizedAt, waiting_for: null })
      .where("id", "=", seasonId)
      .execute();
    const payload: SeasonFinalized = {
      seasonId,
      nextSeasonId: seasonAfter(seasonId),
      finalizedAt: finalizedAt.toISOString(),
      participants: results.length,
    };
    await publish(tx, {
      name: "season.finalized",
      version: 1,
      // The last instant of the season, so that the next one waits for its consequences.
      occurredAt: new Date(boundsOf(seasonId).endsAt.getTime() - 1),
      accountId: null,
      payload,
    });
    return results.length;
  });
}

async function readAll(
  tx: Transaction,
  { page }: SeasonStandings,
  seasonId: string,
): Promise<SeasonStanding[]> {
  const players: SeasonStanding[] = [];
  let read: readonly SeasonStanding[];
  do {
    // oxlint-disable-next-line eslint/no-await-in-loop -- a page begins after the last one
    read = await page(tx, seasonId, players.at(-1)?.accountId, PAGE_SIZE);
    players.push(...read);
  } while (read.length === PAGE_SIZE);
  return players;
}

/** Everybody has a result, and the places are given without a gap to those who are not blocked. */
// [impl:seasons/fr-007#1]
function placePlayers(
  players: readonly SeasonStanding[],
  order: SeasonOrder,
  blocked: ReadonlySet<string>,
): PlacedPlayer[] {
  let last = 0;
  // [impl:seasons/fr-008#1]
  const nextPlace = (accountId: string): number | null => {
    if (blocked.has(accountId)) return null;
    last += 1;
    return last;
  };
  return players
    .toSorted(order)
    .map(({ accountId, level, xp }) => ({ accountId, level, xp, place: nextPlace(accountId) }));
}

async function storeResults(
  tx: Transaction,
  seasonId: string,
  results: readonly PlacedPlayer[],
): Promise<void> {
  const rows = results.map(({ accountId, level, xp, place }) => ({
    season_id: seasonId,
    account_id: accountId,
    level,
    xp,
    place,
  }));
  for (let start = 0; start < rows.length; start += PAGE_SIZE) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction has one connection
    await tx
      .insertInto("platform.season_result")
      .values(rows.slice(start, start + PAGE_SIZE))
      .execute();
  }
}

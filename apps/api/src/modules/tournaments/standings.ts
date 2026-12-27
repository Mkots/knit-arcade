import { z } from "zod";

import { withinTime } from "../../within-time.ts";
import type { TournamentsOptions } from "./dependencies.ts";
import { type Placed, rankEntrants } from "./ranking.ts";
import { readAttempts, readEntries } from "./tables.ts";

const COPY_SECONDS = 3;
const PATIENCE_MS = 100;
/** So many accounts can be asked for at once. */
const GROUP = 100;

const orderSchema = z.array(
  z.object({
    accountId: z.uuid(),
    place: z.int().positive(),
    score: z.int().nonnegative(),
    attempts: z.int().positive(),
  }),
);

/** The provisional order of a tournament, at most some seconds old. */
export type ReadStandings = (tournamentId: string) => Promise<readonly Placed[]>;

type StandingsOptions = Pick<TournamentsOptions, "accounts" | "database" | "logger" | "valkey">;

/**
 * Many readers share one computation: a copy of its result lives in Valkey for some seconds. The final places never come from it, and
 * without it everybody still gets the right order, only at a higher price.
 */
// [impl:tournaments/fr-011#1]
export function createStandings(options: StandingsOptions): ReadStandings {
  const { logger, valkey } = options;
  const computing = new Map<string, Promise<readonly Placed[]>>();
  let isKept = true;

  /** Reports the loss of the copies once, and not with each reader. */
  const ifPossible = async <Result>(command: Promise<Result>): Promise<Result | null> => {
    try {
      const result = await withinTime(command, PATIENCE_MS);
      isKept = true;
      return result;
    } catch {
      if (isKept) logger.warn("standings of tournaments are not kept");
      isKept = false;
      return null;
    }
  };
  const compute = async (tournamentId: string): Promise<readonly Placed[]> => {
    const order = await computeOrder(options, tournamentId);
    const copy = JSON.stringify(order);
    await ifPossible(valkey.set(keyOf(tournamentId), copy, "EX", COPY_SECONDS));
    return order;
  };

  return async (tournamentId) => {
    const copy = readCopy(await ifPossible(valkey.get(keyOf(tournamentId))));
    if (copy !== undefined) return copy;
    const running =
      computing.get(tournamentId) ??
      compute(tournamentId).finally(() => computing.delete(tournamentId));
    computing.set(tournamentId, running);
    return running;
  };
}

const keyOf = (tournamentId: string): string => `tournament:standings:${tournamentId}`;

function readCopy(text: string | null): readonly Placed[] | undefined {
  if (text === null) return undefined;
  try {
    return orderSchema.parse(JSON.parse(text));
  } catch {
    // Whatever is there, the attempts are the truth.
    return undefined;
  }
}

/** Blocked and deleted players have no place, and the next ones move up. */
// [impl:tournaments/fr-010#1]
async function computeOrder(
  { accounts, database }: Pick<StandingsOptions, "accounts" | "database">,
  tournamentId: string,
): Promise<readonly Placed[]> {
  return database.transaction().execute(async (tx) => {
    const attempts = await readAttempts(tx, tournamentId);
    const players = [...new Set(attempts.map(({ accountId }) => accountId))];
    const shown = new Set<string>();
    for (let start = 0; start < players.length; start += GROUP) {
      const accountIds = players.slice(start, start + GROUP);
      // One transaction has one connection.
      // oxlint-disable-next-line eslint/no-await-in-loop
      const found = await accounts.publicAccounts(tx, { accountIds });
      for (const { accountId } of found) shown.add(accountId);
    }
    const entries = await readEntries(tx, tournamentId);
    return rankEntrants(
      entries.filter(({ accountId }) => shown.has(accountId)),
      attempts,
    );
  });
}

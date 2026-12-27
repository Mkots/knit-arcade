import type { RankedPlayer } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { LeaderboardsOptions } from "./dependencies.ts";

/** `publicPlayers` takes no more at once. */
const PLAYERS_AT_ONCE = 100;

export type ShownPlayers = ReadonlyMap<string, RankedPlayer>;

/** What everybody may know about these players. Blocked and deleted ones are missing. */
export async function findPlayers(
  tx: Transaction,
  { publicPlayers }: Pick<LeaderboardsOptions, "publicPlayers">,
  accountIds: readonly string[],
  locale: string,
): Promise<ShownPlayers> {
  const players = new Map<string, RankedPlayer>();
  for (let start = 0; start < accountIds.length; start += PLAYERS_AT_ONCE) {
    const group = accountIds.slice(start, start + PLAYERS_AT_ONCE);
    // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction has one connection
    for (const [id, player] of await publicPlayers(tx, group, locale)) players.set(id, player);
  }
  return players;
}

interface PlacesQuestion<Places> {
  readonly locale: string;
  /** Reads the places as if the excluded accounts did not exist. */
  readonly read: (exclude: readonly string[]) => Promise<Places>;
  readonly accountsOf: (places: Places) => readonly string[];
}

/**
 * Reads places without the players who may not be shown. The transaction has to see one state of the data. Only the clock goes on in it, so a
 * block can begin or end between two questions, and then the places are read once more.
 */
export async function readPlaces<Places>(
  tx: Transaction,
  options: Pick<LeaderboardsOptions, "accounts" | "clock" | "publicPlayers">,
  { locale, read, accountsOf }: PlacesQuestion<Places>,
): Promise<{ readonly places: Places; readonly players: ShownPlayers }> {
  const exclude = await options.accounts.blockedAccounts(tx, options.clock());
  for (;;) {
    /* oxlint-disable eslint/no-await-in-loop -- each round needs the result of the one before */
    const places = await read(exclude);
    const accountIds = accountsOf(places);
    const players = await findPlayers(tx, options, accountIds, locale);
    /* oxlint-enable eslint/no-await-in-loop */
    const missing = accountIds.filter((accountId) => !players.has(accountId));
    if (missing.length === 0) return { places, players };
    exclude.push(...missing);
  }
}

import type { SeasonEntry } from "@knit-arcade/contracts";

import type { ShownPlayers } from "./shown-players.ts";

interface FinalResult {
  readonly accountId: string;
  readonly level: number;
  readonly xp: number;
  /** Null for an account that was blocked when the season was closed. */
  readonly place: number | null;
}

interface FinalPlaces {
  readonly results: readonly FinalResult[];
  readonly players: ShownPlayers;
  /** The last place to show. */
  readonly last: number;
  readonly reader: string | undefined;
}

/**
 * The places of a finished season. A result that is gone with its account and a player who is blocked now look the same, and no other place
 * changes because of them.
 */
// [impl:leaderboards/fr-013#1]
export function describeFinalPlaces({
  results,
  players,
  last,
  reader,
}: FinalPlaces): SeasonEntry[] {
  const byPlace = new Map(results.map((result) => [result.place, result]));
  return Array.from({ length: last }, (_, index) => {
    const place = index + 1;
    const result = byPlace.get(place);
    const player = result && players.get(result.accountId);
    if (result === undefined || player === undefined) {
      return { place, player: null, level: null, xp: null, isOwn: false };
    }
    const { accountId, level, xp } = result;
    return { place, player, level, xp, isOwn: accountId === reader };
  });
}

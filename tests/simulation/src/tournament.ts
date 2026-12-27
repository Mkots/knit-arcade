import { type Attempt, dividePool, type Entrant, rankEntrants } from "@knit-arcade/api/rules";
import { MIN_RANKED } from "@knit-arcade/contracts";

import { finishTournament, payEntry, returnEntry, type World } from "./account.ts";
import type { OpenTournament, Player } from "./day.ts";
import { ENTRY_BEADS } from "./profiles.ts";

/** What a tournament cost somebody, and what it gave back. */
interface Participation {
  readonly player: Player;
  readonly prize: number;
}

export interface Tournament extends OpenTournament {
  /** Pays the prizes, or returns the entries if too few people have a place. */
  readonly end: () => readonly Participation[];
}

/** The tournament of one group for one week. */
export function openTournament(
  world: World,
  { gameId, endsAt }: { readonly gameId: string; readonly endsAt: Date },
): Tournament {
  const players = new Map<string, Player>();
  const entrants: Entrant[] = [];
  const attempts: Attempt[] = [];
  return {
    gameId,
    enter: (player, now) => {
      const { id: accountId } = player.account;
      if (players.has(accountId)) return;
      payEntry(world, player.account, ENTRY_BEADS);
      players.set(accountId, player);
      const entryId = String(entrants.length).padStart(5, "0");
      entrants.push({ entryId, accountId, enteredAt: now });
    },
    attempt: ({ account: { id: accountId } }, performance, chargedAt) => {
      if (players.has(accountId)) attempts.push({ accountId, performance, chargedAt });
    },
    end: () => {
      const placed = rankEntrants(entrants, attempts);
      if (placed.length < MIN_RANKED) {
        for (const { account } of players.values()) returnEntry(world, account, ENTRY_BEADS);
        return [];
      }
      const prizes = dividePool(entrants.length * ENTRY_BEADS);
      const places = new Map(placed.map(({ accountId, place }) => [accountId, place]));
      return Array.from(players, ([accountId, player]) => {
        const place = places.get(accountId);
        const prize = place === undefined ? 0 : (prizes[place - 1] ?? 0);
        const end = { paidBeads: ENTRY_BEADS, place, prize, endsAt };
        finishTournament(world, player.account, end);
        return { player, prize };
      });
    },
  };
}

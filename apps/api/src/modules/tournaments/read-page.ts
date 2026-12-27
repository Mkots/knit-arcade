import {
  type EntryObstacle,
  entryObstacleSchema,
  missingSessionsDetailsSchema,
  SHOWN_PLACES,
  type Tournament,
  type TournamentStanding,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { TournamentsOptions } from "./dependencies.ts";
import { findObstacle } from "./enter.ts";
import { addAttempts, type Placed } from "./ranking.ts";
import { type Reader, summarize } from "./read-list.ts";
import type { ReadStandings } from "./standings.ts";
import { readAttempts, readTournament, selectTournaments, type TournamentRow } from "./tables.ts";

/** A place in the standings, or a final one with its prize. */
type Ranked = Placed & { readonly prizeBeads?: number };

interface PageQuestion {
  readonly tournamentId: string;
  readonly reader: Reader;
}

/** Everything about one tournament, whenever it was. The standings come first, because they use a connection of their own. */
export async function readTournamentPage(
  options: TournamentsOptions,
  readStandings: ReadStandings,
  { tournamentId, reader }: PageQuestion,
): Promise<Tournament | undefined> {
  const { clock, database } = options;
  const now = clock();
  const row = await selectTournaments(database).where("id", "=", tournamentId).executeTakeFirst();
  if (row === undefined) return undefined;
  const tournament = readTournament(row);
  const isLive = tournament.state === "open" || tournament.state === "closing";
  const live = isLive && tournament.startsAt <= now ? await readStandings(tournamentId) : [];
  return database.transaction().execute(async (tx) => {
    const [summary] = await summarize(tx, options, { tournaments: [tournament], now, reader });
    if (summary === undefined) return undefined;
    const ranked = tournament.state === "finalized" ? await readResults(tx, tournamentId) : live;
    const hasStandings = summary.state !== "scheduled" && summary.state !== "cancelled";
    return {
      ...summary,
      now: now.toISOString(),
      cancelReason: tournament.cancelReason,
      standings: hasStandings
        ? {
            provisional: isLive,
            places: await describePlaces(tx, options, { ranked, isLive, reader }),
          }
        : null,
      mine: await describeOwn(tx, tournament, { ranked, accountId: reader.accountId }),
      eligibility: await describeEligibility(tx, options, {
        tournament,
        entered: summary.entered,
        accountId: reader.accountId,
        now,
      }),
    };
  });
}

async function readResults(tx: Transaction, tournamentId: string): Promise<Ranked[]> {
  return tx
    .selectFrom("platform.tournament_result")
    .select(["account_id as accountId", "place", "score", "attempts", "prize_beads as prizeBeads"])
    .where("tournament_id", "=", tournamentId)
    .orderBy("place")
    .execute();
}

/**
 * The first places with the present names. Whoever was blocked or deleted after the finalization keeps the place without a name. In
 * provisional standings they are left out, also if the copy still has them.
 */
async function describePlaces(
  tx: Transaction,
  { publicPlayers }: Pick<TournamentsOptions, "publicPlayers">,
  {
    ranked,
    isLive,
    reader,
  }: {
    readonly ranked: readonly Ranked[];
    readonly isLive: boolean;
    readonly reader: Reader;
  },
): Promise<TournamentStanding[]> {
  const shown = ranked.slice(0, SHOWN_PLACES);
  const accountIds = shown.map(({ accountId }) => accountId);
  const players = await publicPlayers(tx, accountIds, reader.locale);
  return shown
    .filter(({ accountId }) => !isLive || players.has(accountId))
    .map(({ accountId, place, score, attempts, prizeBeads = null }) => ({
      place,
      score,
      attempts,
      prizeBeads,
      player: players.get(accountId) ?? null,
      isOwn: accountId === reader.accountId,
    }));
}

/** The entry of the player who asks, and what it came to. */
async function describeOwn(
  tx: Transaction,
  { id, state }: TournamentRow,
  {
    ranked,
    accountId,
  }: {
    readonly ranked: readonly Ranked[];
    readonly accountId: string | undefined;
  },
): Promise<Tournament["mine"]> {
  if (accountId === undefined) return null;
  const entry = await tx
    .selectFrom("platform.tournament_entry")
    .select(["entered_at", "paid_beads"])
    .where("tournament_id", "=", id)
    .where("account_id", "=", accountId)
    .executeTakeFirst();
  if (entry === undefined) return null;
  const result = {
    enteredAt: entry.entered_at.toISOString(),
    paidBeads: entry.paid_beads,
    returned: state === "cancelled",
  };
  const placed = ranked.find((one) => one.accountId === accountId);
  if (placed !== undefined) {
    const { score, attempts, place, prizeBeads = null } = placed;
    return { ...result, score, attempts, place, prizeBeads };
  }
  // Without a place, for example in a cancelled tournament, the attempts still say what was reached.
  const totals = addAttempts(await readAttempts(tx, id, accountId));
  const { score, attempts } = totals.get(accountId) ?? { score: 0, attempts: 0 };
  const prizeBeads = state === "finalized" ? 0 : null;
  return { ...result, score, attempts, place: null, prizeBeads };
}

interface EligibilityQuestion {
  readonly tournament: TournamentRow;
  readonly entered: boolean | null;
  readonly accountId: string | undefined;
  readonly now: Date;
}

/** Whether the player who asks could enter now. The entry itself checks everything again. */
async function describeEligibility(
  tx: Transaction,
  options: TournamentsOptions,
  { tournament, entered, accountId, now }: EligibilityQuestion,
): Promise<Tournament["eligibility"]> {
  if (accountId === undefined) return null;
  if (entered === true) return { allowed: false, reason: null, missingSessions: 0 };
  const obstacle = await findObstacle(tx, options, { tournament, accountId, now });
  if (obstacle !== undefined) {
    const details = missingSessionsDetailsSchema.safeParse(obstacle.details);
    return {
      allowed: false,
      reason: entryObstacleSchema.parse(obstacle.code),
      missingSessions: details.data?.missingSessions ?? 0,
    };
  }
  const { beads } = await options.wallet.balances(tx, accountId);
  const isAffordable = beads >= tournament.entryBeads;
  const reason: EntryObstacle | null = isAffordable ? null : "insufficient_balance";
  return { allowed: isAffordable, reason, missingSessions: 0 };
}

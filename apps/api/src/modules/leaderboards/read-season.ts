import { SEASON_PLACES, type SeasonEntry, type SeasonRanking } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { levelForXp, seasonXp, seasonXpPlace } from "../progression/index.ts";
import { boundsOf, lastPlace, seasonOf, seasonResults, seasonState } from "../seasons/index.ts";
import type { LeaderboardsOptions } from "./dependencies.ts";
import { describeFinalPlaces } from "./final-season.ts";
import type { Projector } from "./projector.ts";
import type { PlacedPlayer } from "./ranking-store.ts";
import { findPlayers, readPlaces, type ShownPlayers } from "./shown-players.ts";

/** The players on each side of the own place. */
const NEIGHBOURS = 2;

export interface SeasonQuestion {
  /** Without it, the running season. */
  readonly seasonId: string | undefined;
  /** Nobody for a guest. */
  readonly reader: string | undefined;
  readonly locale: string;
}

/** The places of a season before anybody knows how the players look. */
type SeasonPlaces = NonNullable<Awaited<ReturnType<Projector["read"]>>>;

type ReadOptions = Pick<LeaderboardsOptions, "database" | "clock" | "accounts" | "publicPlayers">;

/** The ranking of a season, or nothing for one that has not begun or that the platform does not know. */
export async function readSeason(
  options: ReadOptions,
  projector: Pick<Projector, "read">,
  question: SeasonQuestion,
): Promise<SeasonRanking | undefined> {
  const { clock } = options;
  const now = clock();
  const running = seasonOf(now);
  const { seasonId = running, reader } = question;
  const state =
    // Its row can be missing for a moment after the change of the month.
    seasonId === running
      ? "running"
      : await inOneState(options, (tx) => seasonState(tx, seasonId, now));
  if (state === undefined || state === "upcoming") return undefined;
  const season = { id: seasonId, endsAt: boundsOf(seasonId).endsAt.toISOString() };
  if (state === "finalized") {
    const places = await inOneState(options, (tx) => readFinal(tx, options, seasonId, question));
    return { season: { ...season, state: "final" }, ...places };
  }
  const stored = await readStored(options, projector, seasonId, question);
  const { places, players } = stored ?? (await readLasting(options, seasonId, question));
  const describe = ({ place, accountId, xp }: PlacedPlayer): SeasonEntry => ({
    place,
    player: players.get(accountId) ?? null,
    level: levelForXp(xp),
    xp,
    isOwn: accountId === reader,
  });
  return {
    season: { ...season, state: state === "running" ? "running" : "provisional" },
    entries: places.first.map(describe),
    own:
      reader === undefined
        ? null
        : { place: places.ownPlace ?? null, neighbours: places.neighbours.map(describe) },
  };
}

/** Nothing if the stored ranking cannot be read, or has somebody who was blocked or deleted a moment ago. */
async function readStored(
  options: ReadOptions,
  projector: Pick<Projector, "read">,
  seasonId: string,
  { reader, locale }: SeasonQuestion,
): Promise<{ places: SeasonPlaces; players: ShownPlayers } | undefined> {
  const places = await projector.read(seasonId, { places: SEASON_PLACES, accountId: reader });
  if (places === undefined) return undefined;
  const accountIds = accountsOf(places);
  const players = await inOneState(options, (tx) => findPlayers(tx, options, accountIds, locale));
  return accountIds.every((accountId) => players.has(accountId)) ? { places, players } : undefined;
}

/** The same from the lasting data. It is correct whatever happens to the store. */
// [impl:leaderboards/fr-009#1]
function readLasting(options: ReadOptions, seasonId: string, { reader, locale }: SeasonQuestion) {
  return inOneState(options, (tx) =>
    readPlaces(tx, options, {
      locale,
      read: (exclude) => readFromXp(tx, { seasonId, reader, exclude }),
      accountsOf,
    }),
  );
}

interface XpQuestion {
  readonly seasonId: string;
  readonly reader: string | undefined;
  readonly exclude: readonly string[];
}

// [impl:leaderboards/fr-003#1]
async function readFromXp(
  tx: Transaction,
  { seasonId, reader, exclude }: XpQuestion,
): Promise<SeasonPlaces> {
  const readFrom = async (firstPlace: number, limit: number): Promise<PlacedPlayer[]> => {
    const rows = await seasonXp(tx, { seasonId, exclude, offset: firstPlace - 1, limit });
    return rows.map(({ accountId, xp }, index) => ({ place: firstPlace + index, accountId, xp }));
  };
  const first = await readFrom(1, SEASON_PLACES);
  const ownPlace =
    reader === undefined
      ? undefined
      : await seasonXpPlace(tx, { seasonId, accountId: reader, exclude });
  const neighbours =
    ownPlace === undefined || ownPlace <= SEASON_PLACES
      ? []
      : await readFrom(ownPlace - NEIGHBOURS, 2 * NEIGHBOURS + 1);
  return { first, ownPlace, neighbours };
}

/** A player can be in both lists. */
const accountsOf = ({ first, neighbours }: SeasonPlaces): string[] => [
  ...new Set([...first, ...neighbours].map(({ accountId }) => accountId)),
];

async function readFinal(
  tx: Transaction,
  options: ReadOptions,
  seasonId: string,
  { reader, locale }: SeasonQuestion,
): Promise<Pick<SeasonRanking, "entries" | "own">> {
  const results = await seasonResults(tx, { seasonId, upToPlace: SEASON_PLACES });
  const accountIds = results.map(({ accountId }) => accountId);
  const players = await findPlayers(tx, options, accountIds, locale);
  const last = Math.min(await lastPlace(tx, seasonId), SEASON_PLACES);
  const entries = describeFinalPlaces({ results, players, last, reader });
  if (reader === undefined) return { entries, own: null };
  const [own] = await seasonResults(tx, { seasonId, accountId: reader });
  const place = own?.place ?? null;
  if (own === undefined || place === null || place <= SEASON_PLACES) {
    return { entries, own: { place, neighbours: [] } };
  }
  const player = (await findPlayers(tx, options, [reader], locale)).get(reader) ?? null;
  const { level, xp } = own;
  return { entries, own: { place, neighbours: [{ place, player, level, xp, isOwn: true }] } };
}

/** Places, neighbours and players have to come from the same state of the data. */
const inOneState = <Result>(
  { database }: Pick<LeaderboardsOptions, "database">,
  read: (tx: Transaction) => Promise<Result>,
): Promise<Result> =>
  database
    .transaction()
    .setIsolationLevel("repeatable read")
    .setAccessMode("read only")
    .execute(read);

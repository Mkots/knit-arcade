import type { TournamentQuery, TournamentState, TournamentSummary } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import type { Position } from "../../instant-cursor.ts";
import { chooseText } from "../../localized-text.ts";
import { createPictures, type Locale } from "../../pictures.ts";
import type { TournamentsOptions } from "./dependencies.ts";
import { dividePool } from "./prizes.ts";
import { describeState } from "./state.ts";
import { readTournament, selectTournaments, type TournamentRow } from "./tables.ts";

/** How long the list shows a tournament after its end. */
const SHOWN_MS = 30 * 24 * 60 * 60 * 1000;
const PRIZES = 3;

/** Who asks, and in which language. */
export interface Reader {
  readonly accountId: string | undefined;
  readonly locale: Locale;
}

type SummaryOptions = Pick<TournamentsOptions, "clock" | "gameTitles" | "mediaUrl">;

interface TournamentPage {
  readonly tournaments: readonly TournamentSummary[];
  /** The place of the last one, if there are more after it. */
  readonly next: Position | undefined;
}

/** One page of a state. Scheduled ones are ordered by their start, and all others by their end. */
export async function readTournaments(
  tx: Transaction,
  options: SummaryOptions,
  {
    query,
    after,
    reader,
  }: {
    readonly query: Omit<TournamentQuery, "cursor">;
    readonly after: Position | undefined;
    readonly reader: Reader;
  },
): Promise<TournamentPage> {
  const now = options.clock();
  const { state, gameId, limit } = query;
  const order = state === "scheduled" ? "starts_at" : "ends_at";
  const direction = state === "ended" ? "desc" : "asc";
  let search = selectInState(tx, state, now)
    .orderBy(order, direction)
    .orderBy("id", direction)
    // One more than asked for, to know whether there is another page.
    .limit(limit + 1);
  if (gameId !== undefined) {
    search = search.where("id", "in", (games) =>
      games
        .selectFrom("platform.tournament_game")
        .select("tournament_id")
        .where("game_id", "=", gameId),
    );
  }
  if (after !== undefined) {
    const isAfter = sql.raw(direction === "desc" ? "<" : ">");
    search = search.where(
      sql<boolean>`(${sql.ref(order)}, id) ${isAfter} (${after.instant}, ${after.id}::uuid)`,
    );
  }
  const found = (await search.execute()).map(readTournament);
  const page = found.slice(0, limit);
  const last = found.length > limit ? page.at(-1) : undefined;
  return {
    tournaments: await summarize(tx, options, { tournaments: page, now, reader }),
    next: last && { instant: state === "scheduled" ? last.startsAt : last.endsAt, id: last.id },
  };
}

function selectInState(tx: Transaction, state: TournamentQuery["state"], now: Date) {
  const all = selectTournaments(tx);
  switch (state) {
    case "scheduled":
      return all.where("state", "=", "open").where("starts_at", ">", now);
    case "running":
      return all
        .where("state", "=", "open")
        .where("starts_at", "<=", now)
        .where("ends_at", ">", now);
    case "closing":
      return all.where("state", "in", ["open", "closing"]).where("ends_at", "<=", now);
    case "ended":
      return all
        .where("state", "in", ["finalized", "cancelled"])
        .where("ends_at", ">", new Date(now.getTime() - SHOWN_MS));
  }
}

/** What everybody sees of these tournaments, with three questions for all of them. */
export async function summarize(
  tx: Transaction,
  { gameTitles, mediaUrl }: Pick<SummaryOptions, "gameTitles" | "mediaUrl">,
  {
    tournaments,
    now,
    reader,
  }: {
    readonly tournaments: readonly TournamentRow[];
    readonly now: Date;
    readonly reader: Reader;
  },
): Promise<TournamentSummary[]> {
  if (tournaments.length === 0) return [];
  const { accountId, locale } = reader;
  const entries = await countEntries(
    tx,
    tournaments.map(({ id }) => id),
    accountId,
  );
  const gameIds = new Set(tournaments.flatMap(({ document }) => document.gameIds));
  const games = await gameTitles(tx, [...gameIds]);
  const describePicture = createPictures(mediaUrl, locale);
  return tournaments.map((tournament) => {
    const { id, document, entryBeads, startsAt, endsAt } = tournament;
    const { name, description, picture, kind } = document;
    const state = describeState(tournament, now);
    const { participants, paid, entered } = entries.get(id) ?? NO_ENTRIES;
    return {
      id,
      kind,
      state,
      name: chooseText(name, locale),
      description: description ? chooseText(description, locale) : null,
      picture: picture ? describePicture(picture) : null,
      games: document.gameIds.map((gameId) => {
        const { title, offered } = games.get(gameId) ?? { title: { en: gameId }, offered: false };
        return { id: gameId, title: chooseText(title, locale), offered };
      }),
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      entryBeads,
      ...describePool({ state, participants, paid }),
      participants,
      entered: accountId === undefined ? null : entered,
    };
  });
}

/** A cancelled tournament has returned everything. */
function describePool({
  state,
  participants,
  paid,
}: Pick<Entries, "participants" | "paid"> & { readonly state: TournamentState }): Pick<
  TournamentSummary,
  "poolBeads" | "prizes"
> {
  if (state === "cancelled") return { poolBeads: 0, prizes: null };
  const hasPrizes = participants >= PRIZES;
  return { poolBeads: paid, prizes: hasPrizes ? [...dividePool(paid)] : null };
}

interface Entries {
  readonly participants: number;
  readonly paid: number;
  readonly entered: boolean;
}

const NO_ENTRIES: Entries = { participants: 0, paid: 0, entered: false };

async function countEntries(
  tx: Transaction,
  tournamentIds: readonly string[],
  accountId: string | undefined,
): Promise<ReadonlyMap<string, Entries>> {
  const rows = await tx
    .selectFrom("platform.tournament_entry")
    .select((select) => [
      "tournament_id as id",
      select.fn.countAll<string>().as("participants"),
      select.fn.sum<string>("paid_beads").as("paid"),
      sql<boolean>`coalesce(bool_or(account_id = ${accountId ?? null}::uuid), false)`.as("entered"),
    ])
    .where("tournament_id", "in", tournamentIds)
    .groupBy("tournament_id")
    .execute();
  return new Map(
    rows.map(({ id, participants, paid, entered }) => [
      id,
      { participants: Number(participants), paid: Number(paid), entered },
    ]),
  );
}

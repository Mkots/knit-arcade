import {
  MAX_TOURNAMENT_PAGES,
  type PublicProfile,
  tournamentFinalizedSchema,
  TOURNAMENTS_PER_PAGE,
} from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";
import { sql } from "kysely";
import { z } from "zod";

import { chooseText } from "../../localized-text.ts";
import { toDay } from "../../utc-day.ts";
import type { EventConsumer } from "../outbox/index.ts";
import type { PlayerProfileOptions } from "./dependencies.ts";

const nameSchema = z.record(z.string(), z.string());

/** Keeps the place of everybody who has one. The whole tournament is one delivery, because it locks no wallet. */
// [impl:player-profile/fr-011#1]
export const historyConsumer: EventConsumer = {
  name: "player-profile.history",
  events: ["tournament.finalized"],
  async handle(tx, { payload }) {
    const { tournamentId, name, games, endedAt, participants, ranked } =
      tournamentFinalizedSchema.parse(payload);
    // A deleted account has no profile. One that is being deleted holds this statement back.
    await sql`
      insert into platform.player_tournament_result
        (account_id, tournament_id, name, game_ids, place, participants, ended_at)
      select profile.account_id, ${tournamentId}, ${JSON.stringify(name)}::jsonb, ${games}::text[],
        ranked.place, ${participants}, ${endedAt}
      from unnest(
        ${ranked.map(({ accountId }) => accountId)}::uuid[],
        ${ranked.map(({ place }) => place)}::integer[]
      ) as ranked (account_id, place)
      join platform.player_profile as profile on profile.account_id = ranked.account_id
      for key share of profile
      on conflict do nothing`.execute(tx);
  },
};

interface HistoryQuestion {
  readonly accountId: string;
  readonly page: number;
  readonly locale: string;
}

/** One page of the last tournaments, the newest first. A page after the last one has no entries. */
export async function readHistory(
  tx: Database,
  { gameTitles }: Pick<PlayerProfileOptions, "gameTitles">,
  { accountId, page, locale }: HistoryQuestion,
): Promise<Extract<PublicProfile["tournaments"], { status: "available" }>["data"]> {
  const results = await selectResults(tx, accountId)
    .limit(MAX_TOURNAMENT_PAGES * TOURNAMENTS_PER_PAGE)
    .execute();
  const start = (page - 1) * TOURNAMENTS_PER_PAGE;
  const shown = results.slice(start, start + TOURNAMENTS_PER_PAGE);
  const titles = await gameTitles(tx, [...new Set(shown.flatMap(({ gameIds }) => gameIds))]);
  return {
    page,
    pages: Math.ceil(results.length / TOURNAMENTS_PER_PAGE),
    entries: shown.map(({ name, gameIds, place, participants, endedAt }) => ({
      name: chooseText(nameSchema.parse(name), locale),
      games: gameIds.map((gameId) =>
        chooseText(titles.get(gameId)?.title ?? { en: gameId }, locale),
      ),
      place,
      participants,
      endedOn: describeLastDay(endedAt),
    })),
  };
}

/** The end is excluded, so a tournament that ends at midnight belongs to the day before. */
export const describeLastDay = (endedAt: Date): string => toDay(new Date(endedAt.getTime() - 1));

/** All places, also those that the profile does not show any more. */
export async function exportHistory(tx: Database, accountId: string) {
  const results = await selectResults(tx, accountId).execute();
  return results.map(({ endedAt, ...result }) =>
    Object.assign(result, { endedAt: endedAt.toISOString() }),
  );
}

const selectResults = (tx: Database, accountId: string) =>
  tx
    .selectFrom("platform.player_tournament_result")
    .select(["name", "game_ids as gameIds", "place", "participants", "ended_at as endedAt"])
    .where("account_id", "=", accountId)
    .orderBy("ended_at", "desc")
    .orderBy("tournament_id");

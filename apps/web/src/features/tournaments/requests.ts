import {
  type TournamentList,
  tournamentListSchema,
  type TournamentListState,
  tournamentListStateSchema,
  tournamentSchema,
} from "@knit-arcade/contracts";
import { infiniteQueryOptions, type QueryClient, queryOptions } from "@tanstack/react-query";
import { createIsomorphicFn, createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { loadInTime } from "../app-shell/section.tsx";
import { askPlatform } from "../gateway/ask-platform.ts";
import { type Language, offeredLanguages } from "../language/languages.ts";
import { readListOnServer, readTournamentOnServer } from "./read-tournaments.server.ts";

const TOURNAMENTS = "tournaments";
const FIRST_PAGE = "";

/** Everything that the list shows when it opens, by its section. */
export type InitialLists = Readonly<Partial<Record<TournamentListState, TournamentList>>>;

/** One section of the list, page by page. */
export const listQuery = (
  state: TournamentListState,
  language: Language,
  initial?: TournamentList,
) =>
  infiniteQueryOptions({
    queryKey: [TOURNAMENTS, "list", state, language],
    queryFn: ({ pageParam, signal }) => {
      const question = new URLSearchParams({
        state,
        locale: language,
        ...(pageParam !== FIRST_PAGE && { cursor: pageParam }),
      });
      return loadInTime(
        (limited) =>
          askPlatform(`/tournaments?${question}`, {
            schema: tournamentListSchema,
            signal: limited,
          }),
        signal,
      );
    },
    initialPageParam: FIRST_PAGE,
    getNextPageParam: ({ nextCursor }) => nextCursor,
    retry: false,
    ...(initial !== undefined && {
      initialData: { pages: [initial], pageParams: [FIRST_PAGE] },
      refetchOnMount: false,
    }),
  });

export const tournamentQuery = (tournamentId: string, language: Language) =>
  queryOptions({
    queryKey: [TOURNAMENTS, "page", tournamentId, language],
    queryFn: ({ signal }) =>
      loadInTime(
        (limited) =>
          askPlatform(`/tournaments/${tournamentId}?locale=${language}`, {
            schema: tournamentSchema,
            signal: limited,
          }),
        signal,
      ),
    retry: false,
  });

/** For the loader of the list. In the browser, each section asks for itself. */
export const loadLists = createIsomorphicFn()
  .server(async (language: Language): Promise<InitialLists> => {
    const lists = await Promise.all(
      tournamentListStateSchema.options.map(
        async (state) => [state, await readListOnServer(state, language)] as const,
      ),
    );
    return Object.fromEntries(lists.filter(([, list]) => list !== undefined));
  })
  .client((_language: Language): Promise<InitialLists> => Promise.resolve({}));

export const getTournament = createServerFn({ method: "GET" })
  .validator(z.object({ tournamentId: z.uuid(), language: z.enum(offeredLanguages(true)) }))
  .handler(({ data: { tournamentId, language } }) =>
    readTournamentOnServer(tournamentId, language),
  );

/** Reads the lists and the open tournament again. */
export async function refreshTournaments(client: QueryClient): Promise<void> {
  await client.invalidateQueries({ queryKey: [TOURNAMENTS] });
}

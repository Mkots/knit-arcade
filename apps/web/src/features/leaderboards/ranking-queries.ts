import { gameRankingSchema, seasonRankingSchema } from "@knit-arcade/contracts";
import { queryOptions } from "@tanstack/react-query";
import { createIsomorphicFn } from "@tanstack/react-start";

import { loadInTime } from "../app-shell/section.tsx";
import { askPlatform } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import {
  describeGameRanking,
  describeSeasonRanking,
  type InitialRankings,
  type RankingView,
} from "./ranking-view.ts";
import { readRankingsOnServer } from "./read-rankings.server.ts";

/** Places change all the time, so an open page asks again by itself. */
export const REFRESH_MS = 30_000;

export function seasonRankingQuery(season: string | undefined, language: Language) {
  const path = describeSeasonRanking(season, language);
  return queryOptions({
    queryKey: ["ranking", path],
    queryFn: ({ signal }) =>
      loadInTime(
        (limited) => askPlatform(path, { schema: seasonRankingSchema, signal: limited }),
        signal,
      ),
    retry: false,
    refetchInterval: REFRESH_MS,
  });
}

export function gameRankingQuery(gameId: string, language: Language) {
  const path = describeGameRanking(gameId, language);
  return queryOptions({
    queryKey: ["ranking", path],
    queryFn: ({ signal }) =>
      loadInTime(
        (limited) => askPlatform(path, { schema: gameRankingSchema, signal: limited }),
        signal,
      ),
    retry: false,
    refetchInterval: REFRESH_MS,
  });
}

/** For the loader of the page. In the browser, the page asks itself. */
export const loadRankings = createIsomorphicFn()
  .server((view: RankingView, language: Language) => readRankingsOnServer(view, language))
  .client((_view: RankingView, _language: Language): Promise<InitialRankings> =>
    Promise.resolve({ status: "unasked" }),
  );

import {
  type SeasonAnswer,
  seasonAnswerSchema,
  type SeasonResults,
  seasonResultsSchema,
} from "@knit-arcade/contracts";
import { queryOptions } from "@tanstack/react-query";
import { createIsomorphicFn } from "@tanstack/react-start";

import { loadInTime } from "../app-shell/section.tsx";
import { askPlatform } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import { readSeasonOnServer } from "./read-season.server.ts";

/** Everything about seasons, so that all of it can be read again when a season ends. */
export const SEASON_KEY = ["season"];

function askSeason(language: Language, signal: AbortSignal): Promise<SeasonAnswer> {
  const query = new URLSearchParams({ locale: language });
  return askPlatform(`/season?${query}`, { schema: seasonAnswerSchema, signal });
}

export function askPastSeasons(
  language: Language,
  before: string | undefined,
  signal: AbortSignal,
): Promise<SeasonResults> {
  const query = new URLSearchParams({ locale: language, ...(before !== undefined && { before }) });
  return askPlatform(`/season/results?${query}`, { schema: seasonResultsSchema, signal });
}

export const seasonQuery = (language: Language) =>
  queryOptions({
    queryKey: [...SEASON_KEY, "running", language],
    queryFn: ({ signal }) => loadInTime((limited) => askSeason(language, limited), signal),
    retry: false,
  });

/** A page of the past seasons that lie before this one. */
export const pastSeasonsQuery = (language: Language, before: string | undefined) =>
  queryOptions({
    queryKey: [...SEASON_KEY, "past", language, before ?? null],
    queryFn: ({ signal }) => askPastSeasons(language, before, signal),
  });

/** What is known about the running season when the page opens. */
export type InitialSeason =
  | { readonly status: "current"; readonly answer: SeasonAnswer }
  | { readonly status: "unavailable" }
  /** In the browser. The section asks by itself, so a change of the page does not wait. */
  | { readonly status: "unasked" };

/** For the loader of the page. */
export const loadSeason = createIsomorphicFn()
  .server((language: Language) => readSeasonOnServer(language))
  .client((_language: Language): Promise<InitialSeason> => Promise.resolve({ status: "unasked" }));

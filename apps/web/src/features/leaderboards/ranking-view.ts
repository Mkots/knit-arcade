import type { GameRanking, SeasonAnswer, SeasonRanking } from "@knit-arcade/contracts";

import type { Language } from "../language/languages.ts";

/** What the address asks for. A game comes before a season, because its ranking is always about the running one. */
export interface RankingView {
  readonly game?: string | undefined;
  readonly season?: string | undefined;
}

export const describeSeasonRanking = (
  season: string | undefined,
  language: Language,
): `/${string}` => {
  const question = new URLSearchParams({
    locale: language,
    ...(season !== undefined && { season }),
  });
  return `/leaderboards/season?${question}`;
};

export const describeGameRanking = (gameId: string, language: Language): `/${string}` =>
  `/leaderboards/games/${encodeURIComponent(gameId)}?${new URLSearchParams({ locale: language })}`;

/** What is known when the page opens. The browser asks for everything that is missing. */
export interface InitialRankings {
  readonly status: "current" | "missing" | "unavailable" | "unasked";
  readonly ofSeason?: SeasonRanking;
  readonly ofGame?: GameRanking;
  /** The running season, for the way to the one before it. */
  readonly running?: SeasonAnswer | undefined;
}

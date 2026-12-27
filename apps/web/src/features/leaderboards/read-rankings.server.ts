import {
  gameRankingSchema,
  type SeasonAnswer,
  seasonAnswerSchema,
  seasonRankingSchema,
} from "@knit-arcade/contracts";

import { askForVisitor, UnexpectedStatus } from "../gateway/ask-on-server.server.ts";
import type { Language } from "../language/languages.ts";
import {
  describeGameRanking,
  describeSeasonRanking,
  type InitialRankings,
  type RankingView,
} from "./ranking-view.ts";

const TIMEOUT_MS = 2000;

/** The ranking with the own place of the visitor, for the page that is being rendered. It is never kept. */
export async function readRankingsOnServer(
  view: RankingView,
  language: Language,
): Promise<InitialRankings> {
  const [ranking, running] = await Promise.all([
    readRanking(view, language),
    readRunning(language),
  ]);
  return { ...ranking, running };
}

async function readRanking(
  { game, season }: RankingView,
  language: Language,
): Promise<InitialRankings> {
  try {
    if (game !== undefined) {
      const ofGame = await askForVisitor(describeGameRanking(game, language), {
        schema: gameRankingSchema,
        timeoutMs: TIMEOUT_MS,
      });
      return { status: "current", ofGame };
    }
    const ofSeason = await askForVisitor(describeSeasonRanking(season, language), {
      schema: seasonRankingSchema,
      timeoutMs: TIMEOUT_MS,
    });
    return { status: "current", ofSeason };
  } catch (error) {
    if (error instanceof UnexpectedStatus && error.status === 404) return { status: "missing" };
    console.error("The ranking was not read", error);
    return { status: "unavailable" };
  }
}

/** Only leads to another season, so the page does without it. */
async function readRunning(language: Language): Promise<SeasonAnswer | undefined> {
  try {
    return await askForVisitor(`/season?locale=${language}`, {
      schema: seasonAnswerSchema,
      timeoutMs: TIMEOUT_MS,
    });
  } catch {
    return undefined;
  }
}

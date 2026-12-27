import {
  type Calendar,
  calendarSchema,
  type GameList,
  type LobbyContent,
  lobbyContentSchema,
  type Quests,
  questsSchema,
  type Wallet,
  walletSchema,
} from "@knit-arcade/contracts";
import type { z } from "zod";

import { readWebConfig } from "../../config.server.ts";
import type { PublicAnswer } from "../../public-copy.server.ts";
import { loadGames } from "../game-catalog/load-catalog.server.ts";
import { askForPlayer } from "../gateway/ask-on-server.server.ts";
import type { Language } from "../language/languages.ts";
import {
  chooseTournaments,
  MAX_TOURNAMENTS,
  type Tournament,
  TOURNAMENT_STATES,
  tournamentListSchema,
} from "../lobby/tournaments.ts";
import { describeLanguage, keepAnswers, SOURCE_TIMEOUT_MS } from "./ask-public.server.ts";

/** One source of the lobby: what it says now, what it said before, or nothing. */
export type Part<Value> = Exclude<PublicAnswer<Value>, { readonly status: "missing" }>;

/** What belongs to the day of one player. It is never kept for another load. */
export interface DailyParts {
  readonly quests: Part<Quests>;
  readonly calendar: Part<Calendar>;
  readonly wallet: Part<Wallet>;
}

export interface LobbyAnswer {
  /** Somebody with a session counts as a player as long as nobody knows better. */
  readonly viewer: LobbyContent["viewer"];
  readonly content: Part<LobbyContent>;
  /** Undefined as long as the feature does not exist. */
  readonly tournaments: Part<Tournament[]> | undefined;
  readonly games: Part<GameList>;
  /** Undefined for a guest. */
  readonly daily: DailyParts | undefined;
  readonly loadedAt: number;
}

/** Where the parts come from. All but the first are the same for every visitor. */
export interface LobbySources {
  /** Undefined for a guest. Rejects if the platform does not answer. */
  readonly askForPlayer: () => Promise<LobbyContent | undefined>;
  readonly content: () => Promise<PublicAnswer<LobbyContent>>;
  readonly tournaments: (() => Promise<PublicAnswer<Tournament[]>>) | undefined;
  readonly games: () => Promise<PublicAnswer<GameList>>;
  /** Asks nobody for a guest. */
  readonly daily: () => Promise<DailyParts | undefined>;
}

const askForContent = keepAnswers(lobbyContentSchema);
const askForTournaments = keepAnswers(tournamentListSchema);

/** The feature behind this section does not exist yet, so only the pages for tests ask for it. */
const loadTournaments = async (language: Language): Promise<PublicAnswer<Tournament[]>> => {
  const lists = await Promise.all(
    TOURNAMENT_STATES.map((state) =>
      askForTournaments(
        `/tournaments?${new URLSearchParams({ state, limit: String(MAX_TOURNAMENTS) })}&${describeLanguage(language)}`,
      ),
    ),
  );
  const tournaments: Tournament[] = [];
  let status: "current" | "outdated" = "current";
  for (const list of lists) {
    if (list.status === "missing" || list.status === "unavailable") return list;
    if (list.status === "outdated") status = "outdated";
    tournaments.push(...list.value.tournaments);
  }
  return { status, value: chooseTournaments(tournaments, Date.now()) };
};

/** What every guest sees. */
export const guestSources = (language: Language): LobbySources => ({
  askForPlayer: () => Promise.resolve(undefined),
  content: () => askForContent(`/lobby?${describeLanguage(language)}`),
  tournaments: readWebConfig().testPages ? () => loadTournaments(language) : undefined,
  games: () => loadGames(language),
  daily: () => Promise.resolve(undefined),
});

/** The lobby of the visitor whose page is being rendered. */
export function loadLobby(language: Language): Promise<LobbyAnswer> {
  return collectLobby({
    ...guestSources(language),
    askForPlayer: () =>
      askForPlayer(`/lobby?${describeLanguage(language)}`, {
        schema: lobbyContentSchema,
        timeoutMs: SOURCE_TIMEOUT_MS,
      }),
    daily: () => loadDaily(language),
  });
}

async function loadDaily(language: Language): Promise<DailyParts | undefined> {
  const [quests, calendar, wallet] = await Promise.all([
    askForPart(`/quests?${describeLanguage(language)}`, questsSchema),
    askForPart(`/calendar?${describeLanguage(language)}`, calendarSchema),
    askForPart("/wallet", walletSchema),
  ]);
  if (quests === undefined || calendar === undefined || wallet === undefined) return undefined;
  return { quests, calendar, wallet };
}

/** One part of the day of the player, or undefined for a guest. */
async function askForPart<Schema extends z.ZodType>(
  path: `/${string}`,
  schema: Schema,
): Promise<Part<z.output<Schema>> | undefined> {
  try {
    const value = await askForPlayer(path, { schema, timeoutMs: SOURCE_TIMEOUT_MS });
    return value === undefined ? undefined : { status: "current", value };
  } catch (error) {
    console.error("A part of the day of a player was not read", error);
    return { status: "unavailable" };
  }
}

/** Asks all sources at the same time. Each one fails alone, and none of them delays the page for long. */
// [impl:lobby-content/fr-013#1]
export async function collectLobby(sources: LobbySources): Promise<LobbyAnswer> {
  const [content, tournaments, games, daily] = await Promise.all([
    findContent(sources),
    sources.tournaments?.(),
    sources.games(),
    sources.daily(),
  ]);
  return {
    ...content,
    // Without an address for them there are no tournaments yet, and nothing is wrong.
    tournaments: tournaments?.status === "missing" ? undefined : tournaments,
    games: toPart(games),
    // Somebody whose session has ended is a guest.
    daily: content.viewer === "player" ? daily : undefined,
    loadedAt: Date.now(),
  };
}

/** During an outage, guests get what was public before, and players nothing that is meant for guests. */
// [impl:lobby-content/fr-014#1]
async function findContent({
  askForPlayer: ask,
  content,
}: LobbySources): Promise<Pick<LobbyAnswer, "viewer" | "content">> {
  try {
    const own = await ask();
    if (own !== undefined) {
      return { viewer: own.viewer, content: { status: "current", value: own } };
    }
  } catch (error) {
    console.error("The lobby of a player was not read", error);
    return { viewer: "player", content: { status: "unavailable" } };
  }
  return { viewer: "guest", content: toPart(await content()) };
}

const toPart = <Value>(answer: PublicAnswer<Value>): Part<Value> =>
  answer.status === "missing" ? { status: "unavailable" } : answer;

/** The state of the whole page. It is only a failure if it has neither announcements nor games. */
export function describeLobby({ content, tournaments, games }: LobbyAnswer): Part<null>["status"] {
  if (content.status === "unavailable" && games.status === "unavailable") return "unavailable";
  const parts = [content, games, ...(tournaments === undefined ? [] : [tournaments])];
  return parts.every(({ status }) => status === "current") ? "current" : "outdated";
}

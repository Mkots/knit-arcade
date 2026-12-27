import {
  type GameList,
  seasonIdSchema,
  type SeasonAnswer,
  type SeasonRanking,
} from "@knit-arcade/contracts";
import { SectionState } from "@knit-arcade/ui";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";

import { rankingsTexts, rankingTexts } from "../../texts/leaderboards.ts";
import { seasonTexts } from "../../texts/season.ts";
import { destinationTexts } from "../../texts/shell.ts";
import { LoadedSection } from "../app-shell/section.tsx";
import { CHOICE_LOOK } from "../game-catalog/category-filter.tsx";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { seasonQuery } from "../season/season-query.ts";
import { GamePlaces } from "./game-ranking.tsx";
import { gameRankingQuery, seasonRankingQuery } from "./ranking-queries.ts";
import { RankingRule } from "./ranking-rule.tsx";
import { RankingTable } from "./ranking-table.tsx";
import type { InitialRankings, RankingView } from "./ranking-view.ts";

const LINK = "inline-flex min-h-11 items-center underline";
const LINES = 60;

interface RankingsPageProps {
  readonly view: RankingView;
  readonly initial: InitialRankings;
  /** Without the catalog, the page has no way to the games, and everything else. */
  readonly games: readonly Pick<GameList["games"][number], "id" | "title">[];
}

/** The ranking of a season or of a game, with the way to the others. */
export function RankingsPage({ view, initial, games }: RankingsPageProps): ReactElement {
  const { rankings } = useTexts(destinationTexts);
  const { toSeason } = useTexts(seasonTexts);
  const { game, season } = view;
  const title = games.find(({ id }) => id === game)?.title;
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold">{rankings}</h1>
      <Choices games={games} />
      {game === undefined ? (
        <SeasonView key={season} season={season} initial={initial} />
      ) : (
        <GameView key={game} gameId={game} title={title} initial={initial} />
      )}
      <Link to="/season" className={`${LINK} self-start`}>
        {toSeason}
      </Link>
    </div>
  );
}

/** Links, so that every ranking has an address and opens without scripts. */
function Choices({ games }: Pick<RankingsPageProps, "games">): ReactElement {
  const texts = useTexts(rankingsTexts);
  return (
    <Choice label={texts.choices}>
      <ChoiceLink search={{}}>{texts.season}</ChoiceLink>
      {games.map(({ id, title }) => (
        <ChoiceLink key={id} search={{ game: id }}>
          {title}
        </ChoiceLink>
      ))}
    </Choice>
  );
}

function Choice({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-3">{children}</ul>
    </nav>
  );
}

function ChoiceLink({
  search,
  children,
}: {
  readonly search: RankingView;
  readonly children: string;
}): ReactElement {
  return (
    <li className="max-w-full">
      <Link
        to="/rankings"
        search={search}
        activeOptions={{ exact: true, includeSearch: true }}
        className={`${CHOICE_LOOK} max-w-full wrap-anywhere`}
      >
        {children}
      </Link>
    </li>
  );
}

function SeasonView({
  season,
  initial: { ofSeason, running },
}: {
  readonly season: string | undefined;
  readonly initial: InitialRankings;
}): ReactElement {
  const texts = useTexts(rankingsTexts);
  const language = useLanguage();
  const query = useQuery({
    ...seasonRankingQuery(season, language),
    ...(ofSeason !== undefined && { initialData: ofSeason, refetchOnMount: false }),
  });
  // An address can have anything in the place of a season.
  const id = seasonIdSchema.safeParse(season ?? query.data?.season.id).data;
  const other = season === undefined ? texts.runningSeason : texts.pastSeason;
  return (
    <>
      <Seasons running={running} />
      <LoadedSection
        title={id === undefined ? other : formatsFor(language).season(id)}
        query={query}
        lines={LINES}
        hidesOutdated
      >
        {(ranking) => <SeasonPlaces ranking={ranking} />}
      </LoadedSection>
    </>
  );
}

/** The way to the season before. Older ones are reached from the past seasons of a player. */
function Seasons({ running }: { readonly running: SeasonAnswer | undefined }): ReactElement | null {
  const texts = useTexts(rankingsTexts);
  const language = useLanguage();
  const { data } = useQuery({
    ...seasonQuery(language),
    ...(running !== undefined && { initialData: running, refetchOnMount: false }),
  });
  const previous = data?.previous ?? null;
  if (previous === null) return null;
  return (
    <Choice label={texts.seasons}>
      <ChoiceLink search={{}}>{texts.runningSeason}</ChoiceLink>
      <ChoiceLink search={{ season: previous.id }}>
        {previous.name ?? formatsFor(language).season(previous.id)}
      </ChoiceLink>
    </Choice>
  );
}

function SeasonPlaces({
  ranking: { season, entries, own },
}: {
  readonly ranking: SeasonRanking;
}): ReactElement {
  const texts = useTexts(rankingsTexts);
  const words = useTexts(rankingTexts);
  const isRunning = season.state === "running";
  return (
    <div className="flex flex-col gap-6">
      <RankingRule rule={texts.seasonRule} {...(isRunning && { endsAt: season.endsAt })} />
      {season.state !== "running" && (
        <p className="max-w-[70ch] font-bold">
          {season.state === "final" ? texts.final : texts.provisional}
        </p>
      )}
      {entries.length === 0 ? (
        <Nobody isRunning={isRunning} />
      ) : (
        <RankingTable caption={words.firstPlaces} kind="season" entries={entries} />
      )}
      {own !== null && own.neighbours.length > 0 && (
        <RankingTable caption={words.yourPlace} kind="season" entries={own.neighbours} />
      )}
      {own?.place === null && entries.length > 0 && (
        <p>{isRunning ? words.noOwnXp : words.hadNoPlace}</p>
      )}
    </div>
  );
}

// [impl:leaderboards/fr-010#1]
function Nobody({ isRunning }: { readonly isRunning: boolean }): ReactElement {
  const texts = useTexts(rankingTexts);
  return (
    <SectionState mood="sleeping" text={isRunning ? texts.noXp : texts.nobody}>
      {isRunning && (
        <Link to="/games" className={LINK}>
          {texts.toGames}
        </Link>
      )}
    </SectionState>
  );
}

function GameView({
  gameId,
  title,
  initial: { ofGame },
}: {
  readonly gameId: string;
  readonly title: string | undefined;
  readonly initial: InitialRankings;
}): ReactElement {
  const texts = useTexts(rankingsTexts);
  const { toGame } = useTexts(rankingTexts);
  const query = useQuery({
    ...gameRankingQuery(gameId, useLanguage()),
    ...(ofGame !== undefined && { initialData: ofGame, refetchOnMount: false }),
  });
  return (
    <LoadedSection
      title={title === undefined ? texts.bestScores : texts.bestScoresIn(title)}
      query={query}
      lines={LINES}
      hidesOutdated
    >
      {(ranking) => (
        <GamePlaces
          ranking={ranking}
          step={
            <Link to="/games/$gameId" params={{ gameId }} className={LINK}>
              {toGame}
            </Link>
          }
        />
      )}
    </LoadedSection>
  );
}

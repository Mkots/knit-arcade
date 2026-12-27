import { achievementListSchema, gameRankingSchema } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { gameSectionTexts } from "../../texts/games.ts";
import { AchievementCards } from "../achievements/achievement-card.tsx";
import { Instant } from "../language/instant.tsx";
import { useTexts } from "../language/texts.ts";
import { GamePlaces } from "../leaderboards/game-ranking.tsx";
import { REFRESH_MS } from "../leaderboards/ranking-queries.ts";
import { GameSection } from "./game-section.tsx";
import { type Tournament, tournamentsSchema } from "./section-answers.ts";

const PLACES = 10;
const TOURNAMENTS = 3;

interface GameSectionsProps {
  readonly gameId: string;
}

// [impl:game-catalog/fr-015#1]
export function GameSections({ gameId }: GameSectionsProps): ReactElement {
  return (
    <>
      <RankingSection gameId={gameId} />
      <AchievementsSection gameId={gameId} />
      <TournamentsSection gameId={gameId} />
    </>
  );
}

function RankingSection({ gameId }: GameSectionsProps): ReactElement {
  const texts = useTexts(gameSectionTexts);
  return (
    <GameSection
      title={texts.ranking}
      path={`/leaderboards/games/${gameId}`}
      question={{ limit: String(PLACES) }}
      schema={gameRankingSchema}
      lines={PLACES * 2}
      refreshEvery={REFRESH_MS}
    >
      {(ranking) => (
        <>
          <GamePlaces ranking={ranking} />
          <Link
            to="/rankings"
            search={{ game: gameId }}
            className="inline-flex min-h-11 items-center self-start underline"
          >
            {texts.wholeRanking}
          </Link>
        </>
      )}
    </GameSection>
  );
}

function AchievementsSection({ gameId }: GameSectionsProps): ReactElement {
  const texts = useTexts(gameSectionTexts);
  return (
    <GameSection
      title={texts.achievements}
      path="/achievements"
      question={{ gameId }}
      schema={achievementListSchema}
      lines={6}
      isEmpty={({ achievements }) => achievements.length === 0}
      empty={{ text: texts.noAchievements }}
    >
      {({ achievements }) => <AchievementCards achievements={achievements} />}
    </GameSection>
  );
}

function TournamentsSection({ gameId }: GameSectionsProps): ReactElement {
  const texts = useTexts(gameSectionTexts);
  return (
    <GameSection
      title={texts.tournaments}
      path="/tournaments"
      question={{ state: "running", gameId, limit: String(TOURNAMENTS) }}
      schema={tournamentsSchema}
      lines={TOURNAMENTS}
      isEmpty={({ tournaments }) => tournaments.every(hasEnded)}
      empty="left_out"
    >
      {({ tournaments }) => (
        <TournamentList
          tournaments={tournaments.filter((one) => !hasEnded(one)).slice(0, TOURNAMENTS)}
        />
      )}
    </GameSection>
  );
}

/** The answer has none, but the page may be open for longer than a tournament runs. */
const hasEnded = ({ endsAt }: Tournament): boolean => Date.parse(endsAt) <= Date.now();

function TournamentList({
  tournaments,
}: {
  readonly tournaments: readonly Tournament[];
}): ReactElement {
  const texts = useTexts(gameSectionTexts);
  return (
    <ul className="flex flex-col gap-2">
      {tournaments.map(({ id, name, endsAt }) => (
        <li key={id}>
          <Link
            to="/tournaments/$tournamentId"
            params={{ tournamentId: id }}
            className="inline-flex min-h-11 items-center font-bold underline"
          >
            {name}
          </Link>{" "}
          {texts.ends} <Instant value={endsAt} isEnd />
        </li>
      ))}
    </ul>
  );
}

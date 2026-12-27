import { Link, useRouter } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { gameSectionTexts } from "../../texts/games.ts";
import { formatsFor } from "../language/formats.ts";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { GameSection } from "./game-section.tsx";
import {
  type Achievement,
  achievementsSchema,
  type Ranking,
  rankingSchema,
  type Tournament,
  tournamentsSchema,
} from "./section-answers.ts";

const PLACES = 10;
const TOURNAMENTS = 3;

/** The feature behind a section adds its name here, and the section appears. Until then, only pages for tests have it. */
const OPEN_SECTIONS: ReadonlySet<string> = new Set<"ranking" | "achievements" | "tournaments">([
  "tournaments",
]);

interface GameSectionsProps {
  readonly gameId: string;
}

export function GameSections({ gameId }: GameSectionsProps): ReactElement {
  const { testPages } = useRouter().options.context;
  const isOpen = (name: string) => testPages || OPEN_SECTIONS.has(name);
  return (
    <>
      {isOpen("ranking") && <RankingSection gameId={gameId} />}
      {isOpen("achievements") && <AchievementsSection gameId={gameId} />}
      {isOpen("tournaments") && <TournamentsSection gameId={gameId} />}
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
      schema={rankingSchema}
      lines={PLACES}
      isEmpty={({ entries }) => entries.length === 0}
      empty={{ text: texts.noScores }}
    >
      {({ entries }) => <RankingList entries={entries.slice(0, PLACES)} />}
    </GameSection>
  );
}

function RankingList({ entries }: Ranking): ReactElement {
  const texts = useTexts(gameSectionTexts);
  const { number } = formatsFor(useLanguage());
  return (
    <ol className="flex max-w-lg flex-col gap-1">
      {entries.map(({ place, player, score, isOwn }) => (
        <li
          key={place}
          className={`flex flex-wrap justify-between gap-x-4 ${isOwn ? "font-bold" : ""}`}
        >
          <span>
            {`${number(place)}. ${player?.nickname ?? texts.formerPlayer}`}
            {isOwn && ` (${texts.you})`}
          </span>
          <span>{number(score)}</span>
        </li>
      ))}
    </ol>
  );
}

function AchievementsSection({ gameId }: GameSectionsProps): ReactElement {
  const texts = useTexts(gameSectionTexts);
  return (
    <GameSection
      title={texts.achievements}
      path="/achievements"
      question={{ gameId }}
      schema={achievementsSchema}
      lines={6}
      isEmpty={({ achievements }) => achievements.length === 0}
      empty={{ text: texts.noAchievements }}
    >
      {({ achievements }) => (
        <ul className="grid gap-4 sm:grid-cols-2">
          {achievements.map((achievement) => (
            // One that belongs to a season appears once for each season.
            <li
              key={`${achievement.id} ${achievement.period.seasonId ?? ""}`}
              className="rounded-patch bg-linen flex flex-col gap-2 p-4"
            >
              <AchievementDetails achievement={achievement} />
            </li>
          ))}
        </ul>
      )}
    </GameSection>
  );
}

function AchievementDetails({ achievement }: { readonly achievement: Achievement }): ReactElement {
  const texts = useTexts(gameSectionTexts);
  const { number } = formatsFor(useLanguage());
  const { title, description, value, tiers } = achievement;
  const next = tiers.find(({ unlockedAt }) => unlockedAt === null);
  return (
    <>
      <h3 className="font-bold">{title}</h3>
      <p>{description}</p>
      <ul className="flex flex-wrap gap-x-4 text-sm">
        {tiers.map(({ tier, threshold, unlockedAt }) => (
          <li key={tier}>
            {texts[tier]} {number(threshold)}
            {unlockedAt !== null && ` (${texts.unlocked})`}
          </li>
        ))}
      </ul>
      {value !== null && (
        <p className="font-bold">
          {next === undefined
            ? texts.complete
            : texts.progress(number(value), number(next.threshold))}
        </p>
      )}
    </>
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

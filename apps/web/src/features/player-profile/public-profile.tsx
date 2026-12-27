import type { PublicProfile } from "@knit-arcade/contracts";
import { SectionState, Skeleton } from "@knit-arcade/ui";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";

import { sectionTexts } from "../../texts/errors.ts";
import { headTexts } from "../../texts/heads.ts";
import { publicProfileTexts, tierTexts } from "../../texts/player-profile.ts";
import { LoadedSection } from "../app-shell/section.tsx";
import { PlatformError } from "../gateway/ask-platform.ts";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { Look } from "./portrait.tsx";

const CARD = "rounded-patch bg-linen shadow-patch flex min-w-0 flex-col gap-3 p-4 wrap-anywhere";
const FACTS = "grid grid-cols-[auto_1fr] gap-x-4 gap-y-1";
const LINK = "inline-flex min-h-11 min-w-11 items-center underline";

type Part<Data> = { status: "available"; data: Data } | { status: "unavailable" };
type DataOf<Name extends "games" | "tournaments" | "achievements"> = Extract<
  PublicProfile[Name],
  { status: "available" }
>["data"];

/** What everybody sees of a player. */
export function PublicProfilePage({ profile }: { readonly profile: PublicProfile }): ReactElement {
  const texts = useTexts(publicProfileTexts);
  const { season, number } = formatsFor(useLanguage());
  const { nickname, appearance, registeredIn, level, games, tournaments, achievements } = profile;
  return (
    <div className="flex flex-col gap-8">
      <Look appearance={appearance}>
        <h1 className="text-3xl font-bold">{nickname}</h1>
        <p className="text-bark">{texts.since(season(registeredIn))}</p>
      </Look>
      <ProfilePart title={texts.level} part={level} lines={2}>
        {(now) => <p>{texts.levelIn(number(now.level), now.season.name)}</p>}
      </ProfilePart>
      <ProfilePart
        title={texts.games}
        part={games}
        lines={6}
        isEmpty={(list) => list.length === 0}
        empty={texts.noGames}
      >
        {(list) => <Games games={list} />}
      </ProfilePart>
      <ProfilePart
        title={texts.tournaments}
        part={tournaments}
        lines={6}
        isEmpty={({ pages }) => pages === 0}
        empty={texts.noTournaments}
      >
        {(history) => <Tournaments nickname={nickname} history={history} />}
      </ProfilePart>
      <ProfilePart
        title={texts.achievements}
        part={achievements}
        lines={4}
        isEmpty={(list) => list.length === 0}
        empty={texts.noAchievements}
      >
        {(list) => <Achievements achievements={list} />}
      </ProfilePart>
    </div>
  );
}

interface ProfilePartProps<Data> {
  readonly title: string;
  readonly part: Part<Data>;
  readonly lines: number;
  readonly isEmpty?: (data: Data) => boolean;
  readonly empty?: string;
  readonly children: (data: Data) => ReactNode;
}

/** One source of the profile. If it failed, another try loads the whole profile again, and the others stay visible meanwhile. */
// [impl:player-profile/fr-015#1]
function ProfilePart<Data>({
  title,
  part,
  lines,
  isEmpty,
  empty,
  children,
}: ProfilePartProps<Data>): ReactElement {
  const router = useRouter();
  const isFetching = useRouterState({ select: ({ isLoading }) => isLoading });
  const query = {
    data: part.status === "available" ? part.data : undefined,
    error: part.status === "available" ? null : new PlatformError("unavailable"),
    isFetching,
    refetch: () => router.invalidate(),
  };
  return (
    <LoadedSection
      title={title}
      query={query}
      lines={lines}
      {...(isEmpty !== undefined && empty !== undefined && { isEmpty, empty: { text: empty } })}
    >
      {children}
    </LoadedSection>
  );
}

function Games({ games }: { readonly games: DataOf<"games"> }): ReactElement {
  const texts = useTexts(publicProfileTexts);
  const { number } = formatsFor(useLanguage());
  return (
    <ul className="xs:grid-cols-2 grid gap-4 lg:grid-cols-3">
      {games.map(({ gameId, title, sessions, bestScore, bestPerformance }) => (
        <li key={gameId ?? title} className={CARD}>
          <h3 className="text-lg font-bold">
            {gameId === undefined ? (
              title
            ) : (
              <Link to="/games/$gameId" params={{ gameId }} className={LINK}>
                {title}
              </Link>
            )}
          </h3>
          <dl className={FACTS}>
            <dt className="text-bark">{texts.sessions}</dt>
            <dd className="font-bold">{number(sessions)}</dd>
            <dt className="text-bark">{texts.bestScore}</dt>
            <dd className="font-bold">{number(bestScore)}</dd>
            <dt className="text-bark">{texts.bestPerformance}</dt>
            <dd className="font-bold">{number(bestPerformance)}</dd>
          </dl>
        </li>
      ))}
    </ul>
  );
}

interface TournamentsProps {
  readonly nickname: string;
  readonly history: DataOf<"tournaments">;
}

function Tournaments({
  nickname,
  history: { page, pages, entries },
}: TournamentsProps): ReactElement {
  const texts = useTexts(publicProfileTexts);
  const { number, date } = formatsFor(useLanguage());
  return (
    <>
      <ul className="xs:grid-cols-2 grid gap-4 lg:grid-cols-3">
        {entries.map(({ name, games, place, participants, endedOn }, index) => (
          // Two tournaments can have the same name and the same day.
          // oxlint-disable-next-line react/no-array-index-key
          <li key={`${page} ${index}`} className={CARD}>
            <h3 className="text-lg font-bold">{name}</h3>
            <p className="font-bold">{texts.place(number(place), number(participants))}</p>
            <p>{games.join(", ")}</p>
            <p className="text-bark">
              <time dateTime={endedOn}>{date(endedOn)}</time>
            </p>
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <nav aria-label={texts.tournamentPages}>
          <ul className="flex flex-wrap gap-3">
            {Array.from({ length: pages }, (_, index) => index + 1).map((each) => (
              <li key={each}>
                <Link
                  to="/players/$nickname"
                  params={{ nickname }}
                  {...(each > 1 && { search: { page: each } })}
                  resetScroll={false}
                  aria-current={each === page ? "page" : undefined}
                  aria-label={texts.page(number(each))}
                  className={`${LINK} rounded-mark border-seam aria-[current=page]:bg-berry aria-[current=page]:text-wool justify-center border px-3 aria-[current=page]:font-bold`}
                >
                  {number(each)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}

function Achievements({
  achievements,
}: {
  readonly achievements: DataOf<"achievements">;
}): ReactElement {
  const tiers = useTexts(tierTexts);
  return (
    <ul className="xs:grid-cols-2 grid gap-4 lg:grid-cols-3">
      {achievements.map(({ title, tier }) => (
        <li key={title} className={CARD}>
          <h3 className="text-lg font-bold">{title}</h3>
          <p>{tiers[tier]}</p>
        </li>
      ))}
    </ul>
  );
}

/** Holds the place of a profile that takes its time. */
export function WaitingProfile(): ReactElement {
  const { player } = useTexts(headTexts);
  const { loading } = useTexts(sectionTexts);
  return (
    <div aria-busy="true" className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold">{player}</h1>
      <SectionState mood="thinking" text={loading}>
        <div className="w-full">
          <Skeleton lines={12} />
        </div>
      </SectionState>
    </div>
  );
}

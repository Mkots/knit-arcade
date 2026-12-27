import { gameListSchema, type LobbyContent, lobbyContentSchema } from "@knit-arcade/contracts";
import { Button, SectionState } from "@knit-arcade/ui";
import { Link } from "@tanstack/react-router";
import { lazy, type ReactElement, Suspense } from "react";

import { catalogTexts } from "../../texts/games.ts";
import { lobbyTexts } from "../../texts/lobby.ts";
import { shellTexts } from "../../texts/shell.ts";
import { LoadedSection } from "../app-shell/section.tsx";
import { GameCards } from "../game-catalog/game-card.tsx";
import { askPlatform } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { PlatformStatus } from "../platform-status/platform-status.tsx";
import type { LobbyAnswer, Part } from "../public-content/load-lobby.server.ts";
import { ActiveTournaments } from "./active-tournaments.tsx";
import { Banners } from "./banners.tsx";
import { BuiltInBanner } from "./built-in-banner.tsx";
import { Promotions } from "./promotions.tsx";
import {
  chooseTournaments,
  MAX_TOURNAMENTS,
  type Tournament,
  TOURNAMENT_STATES,
  tournamentListSchema,
} from "./tournaments.ts";
import { type PartQuery, usePart } from "./use-part.ts";

/** Only players have a day. For a guest, its scripts would delay the picture of the banner. */
const DailyBlock = lazy(async () => {
  const module = await import("./daily-block.tsx");
  return { default: module.DailyBlock };
});

interface LobbyProps {
  readonly apiUrl: string;
  readonly lobby: LobbyAnswer;
}

/** The start page. Its sections and their order are fixed, and the editors only fill them. */
// [impl:engineering-foundation/fr-007#1]
// [impl:lobby-content/fr-001#1]
export function Lobby({ apiUrl, lobby }: LobbyProps): ReactElement {
  const { viewer, content, tournaments, games, daily, loadedAt } = lobby;
  const { brand } = useTexts(shellTexts);
  const texts = useTexts(lobbyTexts);
  const language = useLanguage();
  const announcements = usePart({
    key: ["content", loadedAt],
    part: content,
    load: (signal) =>
      askPlatform(`/lobby?locale=${language}`, { schema: lobbyContentSchema, signal }),
  });
  const isOutdated = [content, tournaments, games].some((part) => part?.status === "outdated");
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h1 className="text-3xl font-bold">{brand}</h1>
        <PlatformStatus apiUrl={apiUrl} />
      </div>
      {isOutdated && <p className="rounded-mark border-seam border p-4">{texts.outdated}</p>}
      <section aria-label={texts.announcements} className="flex flex-col gap-4">
        <Announcements query={announcements} viewer={viewer} />
      </section>
      {tournaments !== undefined && (
        <TournamentsSection part={tournaments} loadedAt={loadedAt} language={language} />
      )}
      <GamesSection part={games} loadedAt={loadedAt} language={language} />
      {announcements.data !== undefined && announcements.data.promotions.length > 0 && (
        <LoadedSection title={texts.promotions} query={announcements} lines={4}>
          {({ promotions }) => <Promotions promotions={promotions} />}
        </LoadedSection>
      )}
      {daily !== undefined && (
        <Suspense>
          <DailyBlock parts={daily} loadedAt={loadedAt} />
        </Suspense>
      )}
    </div>
  );
}

function Announcements({
  query: { data, isFetching, refetch },
  viewer,
}: {
  readonly query: PartQuery<LobbyContent>;
  readonly viewer: LobbyAnswer["viewer"];
}): ReactElement {
  const texts = useTexts(lobbyTexts);
  if (data !== undefined && data.banners.length > 0) return <Banners banners={data.banners} />;
  return (
    <>
      <BuiltInBanner />
      {data === undefined && (
        <SectionState
          mood="sad"
          text={viewer === "player" ? texts.ownFailed : texts.announcementsFailed}
        >
          <Button aria-disabled={isFetching} onClick={() => void refetch()}>
            {texts.retry}
          </Button>
        </SectionState>
      )}
    </>
  );
}

interface SourceProps<Value> {
  readonly part: Part<Value>;
  readonly loadedAt: number;
  readonly language: Language;
}

function GamesSection({
  part,
  loadedAt,
  language,
}: SourceProps<Parameters<typeof GameCards>[0]>): ReactElement {
  const { games: title } = useTexts(lobbyTexts);
  const { empty } = useTexts(catalogTexts);
  const query = usePart({
    key: ["games", loadedAt],
    part,
    load: (signal) => askPlatform(`/games?locale=${language}`, { schema: gameListSchema, signal }),
  });
  return (
    <LoadedSection
      title={title}
      query={query}
      lines={8}
      isEmpty={({ games }) => games.length === 0}
      empty={{ text: empty }}
    >
      {({ games, categories }) => <GameCards games={games} categories={categories} heading="h3" />}
    </LoadedSection>
  );
}

function TournamentsSection({ part, loadedAt, language }: SourceProps<Tournament[]>): ReactElement {
  const texts = useTexts(lobbyTexts);
  const query = usePart({
    key: ["tournaments", loadedAt],
    part,
    load: (signal) => readTournaments(language, signal),
  });
  return (
    <LoadedSection
      title={texts.tournaments}
      query={query}
      lines={4}
      isEmpty={(tournaments) => tournaments.length === 0}
      empty={{
        text: texts.noTournaments,
        step: (
          <Link to="/tournaments" className="inline-flex min-h-11 items-center underline">
            {texts.allTournaments}
          </Link>
        ),
      }}
    >
      {(tournaments) => <ActiveTournaments tournaments={tournaments} loadedAt={loadedAt} />}
    </LoadedSection>
  );
}

async function readTournaments(language: Language, signal: AbortSignal): Promise<Tournament[]> {
  const lists = await Promise.all(
    TOURNAMENT_STATES.map((state) =>
      askPlatform(`/tournaments?state=${state}&limit=${MAX_TOURNAMENTS}&locale=${language}`, {
        schema: tournamentListSchema,
        signal,
      }),
    ),
  );
  return chooseTournaments(
    lists.flatMap(({ tournaments }) => tournaments),
    Date.now(),
  );
}

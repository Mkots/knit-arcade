import { openGameSessionsSchema } from "@knit-arcade/contracts";
import { type GameManifest, gameManifestSchema } from "@knit-arcade/game-protocol";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { Navigate, useHydrated, useRouter } from "@tanstack/react-router";
import { type ReactElement, useState } from "react";

import { gamePageTexts } from "../../texts/games.ts";
import { sessionTexts } from "../../texts/play.ts";
import type { Visitor } from "../account/account-query.ts";
import { askPlatform } from "../gateway/ask-platform.ts";
import { useTexts } from "../language/texts.ts";
import { decideLaunch, type GameSource, readLaunchChoice } from "./launch-choice.ts";
import { PlayArea } from "./play-area.tsx";

interface PlayPageProps {
  readonly gameId: string;
  readonly source: GameSource;
  /** Nothing if the game was withdrawn. An open session brings its own. */
  readonly manifest: GameManifest | undefined;
  readonly trustedOrigins: readonly string[];
  readonly gameServerUrl: string;
  readonly visitor: Visitor;
}

/** Is only read when the page is opened. What happens afterwards is told by the frame. */
const openSessionQuery = queryOptions({
  queryKey: ["game-sessions", "open"],
  queryFn: ({ signal }) =>
    askPlatform("/game-sessions?state=open", { schema: openGameSessionsSchema, signal }),
  retry: false,
  staleTime: Infinity,
  gcTime: 0,
});

/** Plays a game as the visitor chose it. The choice is only known in the browser. */
export function PlayPage(props: PlayPageProps): ReactElement {
  return useHydrated() ? <Opening {...props} /> : <Loading />;
}

function Opening({ gameId, source, manifest, visitor, ...frame }: PlayPageProps): ReactElement {
  const texts = useTexts(sessionTexts);
  const { withdrawn } = useTexts(gamePageTexts);
  const { history } = useRouter();
  const [choice] = useState(() => readLaunchChoice(history.location.state));
  const isGuest = visitor.status === "known" && visitor.account === null;
  const hasToAsk = !isGuest && choice?.mode !== "demo";
  const { data, isPending } = useQuery({ ...openSessionQuery, enabled: hasToAsk });
  if (hasToAsk && isPending) return <Loading />;

  const launch = decideLaunch({ gameId, source, choice, session: data?.sessions[0] });
  if (launch.kind === "game_page") {
    const page: string = `/games/${gameId}`;
    return <Navigate to={page} replace />;
  }
  if (launch.kind === "withdrawn") return <p>{withdrawn}</p>;

  // The version of the game that was in force at the charge. The catalog may offer another one, or none.
  const played =
    launch.kind === "resume"
      ? gameManifestSchema.safeParse(launch.session.manifest).data
      : manifest;
  if (played === undefined) {
    return (
      <section className="flex flex-col items-start gap-3">
        <h2 className="text-xl font-bold">{texts.notAvailable}</h2>
        <p>{texts.notAvailableText}</p>
      </section>
    );
  }
  return <PlayArea {...frame} manifest={played} launch={launch} isGuest={isGuest} />;
}

function Loading(): ReactElement {
  return <output className="font-bold">{useTexts(sessionTexts).loading}</output>;
}

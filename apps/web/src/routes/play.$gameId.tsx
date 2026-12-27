import {
  createFileRoute,
  Link,
  notFound,
  rootRouteId,
  useLoaderData,
} from "@tanstack/react-router";
import type { ReactElement } from "react";

import { GameFrame } from "../features/game-frame/game-frame.tsx";
import { getGame } from "../features/game-frame/get-game.ts";
import { useTexts } from "../features/language/texts.ts";
import { PlayPage } from "../features/play/play-page.tsx";
import { playTexts } from "../texts/play.ts";
import { pageTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/play/$gameId")({
  staticData: { playPage: true },
  loader: async ({ context: { language }, params: { gameId } }) => {
    const game = await getGame({ data: { gameId, language } });
    if (game.status === "unknown") throw notFound();
    return game;
  },
  // An older answer could open a game that was withdrawn since.
  gcTime: 0,
  // The catalog has a page for its games, and nobody is meant to find the others.
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  // Another game is another page, with a frame and a choice of its own.
  remountDeps: ({ params }) => params,
  component: GamePage,
});

function GamePage(): ReactElement {
  const texts = useTexts(playTexts);
  const { back } = useTexts(pageTexts);
  const game = Route.useLoaderData();
  return (
    <div className="mx-auto flex max-w-5xl flex-col items-start gap-6">
      <Link to="/" className="inline-flex min-h-11 items-center underline">
        {back}
      </Link>
      <h1 className="text-3xl font-bold">{titleOf(game) ?? texts.refused}</h1>
      {game.status === "found" || game.status === "withdrawn" ? (
        <KnownGame game={game} />
      ) : (
        <p>{game.status === "invalid" ? texts.invalid : texts.unavailable}</p>
      )}
    </div>
  );
}

type Game = ReturnType<typeof Route.useLoaderData>;

function titleOf(game: Game): string | undefined {
  if (game.status === "found") return game.manifest.title;
  return game.status === "withdrawn" ? game.title : undefined;
}

function KnownGame({
  game,
}: {
  readonly game: Extract<Game, { status: "found" | "withdrawn" }>;
}): ReactElement {
  const { gameId } = Route.useParams();
  const visitor = useLoaderData({ from: rootRouteId, select: (page) => page.visitor });
  const { trustedOrigins, gameServerUrl } = game;
  const manifest = game.status === "found" ? game.manifest : undefined;
  if (manifest !== undefined && !manifest.capabilities.includes("play")) {
    return <GameFrame manifest={manifest} trustedOrigins={trustedOrigins} />;
  }
  return (
    <PlayPage
      gameId={gameId}
      source={game.status === "found" ? game.source : "withdrawn"}
      manifest={manifest}
      trustedOrigins={trustedOrigins}
      gameServerUrl={gameServerUrl}
      visitor={visitor}
    />
  );
}

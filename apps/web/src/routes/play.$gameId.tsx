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
  loader: async ({ params }) => {
    const game = await getGame({ data: params.gameId });
    if (game.status === "unknown") throw notFound();
    return game;
  },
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
      <h1 className="text-3xl font-bold">
        {game.status === "found" ? game.manifest.title : texts.refused}
      </h1>
      {game.status === "found" ? (
        <FoundGame {...game} />
      ) : (
        <p>{game.status === "invalid" ? texts.invalid : texts.unavailable}</p>
      )}
    </div>
  );
}

function FoundGame(
  game: Extract<ReturnType<typeof Route.useLoaderData>, { status: "found" }>,
): ReactElement {
  const visitor = useLoaderData({ from: rootRouteId, select: (page) => page.visitor });
  const { source, manifest, trustedOrigins, gameServerUrl } = game;
  if (!manifest.capabilities.includes("play")) {
    return <GameFrame manifest={manifest} trustedOrigins={trustedOrigins} />;
  }
  return (
    <PlayPage
      source={source}
      manifest={manifest}
      trustedOrigins={trustedOrigins}
      gameServerUrl={gameServerUrl}
      visitor={visitor}
    />
  );
}

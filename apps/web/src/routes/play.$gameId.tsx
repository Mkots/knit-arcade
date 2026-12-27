import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { GameFrame } from "../features/game-frame/game-frame.tsx";
import { getGame } from "../features/game-frame/get-game.ts";
import { useTexts } from "../features/language/texts.ts";
import { playTexts } from "../texts/play.ts";
import { pageTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/play/$gameId")({
  staticData: { playPage: true },
  loader: async ({ params }) => {
    const game = await getGame({ data: params.gameId });
    if (game.status === "unknown") throw notFound();
    return game;
  },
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
        <GameFrame manifest={game.manifest} trustedOrigins={game.trustedOrigins} />
      ) : (
        <p>{game.status === "invalid" ? texts.invalid : texts.unavailable}</p>
      )}
    </div>
  );
}

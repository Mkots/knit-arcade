import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { GameFrame } from "../features/game-frame/game-frame.tsx";
import { getGame } from "../features/game-frame/get-game.ts";

export const Route = createFileRoute("/play/$gameId")({
  loader: async ({ params }) => {
    const game = await getGame({ data: params.gameId });
    if (game.status === "unknown") throw notFound();
    return game;
  },
  component: GamePage,
});

function GamePage(): ReactElement {
  const game = Route.useLoaderData();
  return (
    <main className="mx-auto flex max-w-5xl flex-col items-start gap-6 p-6">
      <Link to="/" className="underline">
        Knit Arcade
      </Link>
      <h1 className="text-3xl font-bold">
        {game.status === "found" ? game.manifest.title : "This game cannot be opened"}
      </h1>
      {game.status === "found" ? (
        <GameFrame manifest={game.manifest} trustedOrigins={game.trustedOrigins} />
      ) : (
        <p>
          {game.status === "invalid"
            ? "Its registration is not valid."
            : "The arcade cannot find its list of games right now."}
        </p>
      )}
    </main>
  );
}

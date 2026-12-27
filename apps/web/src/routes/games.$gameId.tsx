import { createFileRoute, notFound } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { describePage } from "../features/app-shell/page-title.ts";
import { Unavailable } from "../features/app-shell/unavailable.tsx";
import { GamePage, WithdrawnGame } from "../features/game-catalog/game-page.tsx";
import { getGameDetails } from "../features/game-catalog/get-catalog.ts";
import { describeVideoGame } from "../features/game-catalog/video-game-data.ts";
import { textsIn, useTexts } from "../features/language/texts.ts";
import { describeListedPage } from "../features/search-engines/describe-page.ts";
import { describeFreshness, hideFromSearch } from "../public-page.ts";
import { gamePageTexts } from "../texts/games.ts";
import { destinationTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/games/$gameId")({
  loader: async ({ context: { language }, params: { gameId } }) => {
    const answer = await getGameDetails({ data: { gameId, language } });
    describeFreshness(answer.status);
    if (answer.status === "missing") throw notFound();
    if (answer.status !== "unavailable" && answer.value.status !== "offered") hideFromSearch();
    return answer;
  },
  head: ({ loaderData, match: { context } }) => {
    const { language } = context;
    if (loaderData === undefined || loaderData.status === "unavailable") {
      return describePage(language, textsIn(destinationTexts, language).games);
    }
    const { status, game } = loaderData.value;
    if (status !== "offered") return describePage(language, game.title);
    return describeListedPage(context, {
      path: `/games/${game.id}`,
      name: game.title,
      description: game.shortDescription,
      picture: game.cover.landscape,
      structured: describeVideoGame(game),
    });
  },
  component: Page,
});

function Page(): ReactElement {
  const answer = Route.useLoaderData();
  const { unavailable } = useTexts(gamePageTexts);
  const { games } = useTexts(destinationTexts);
  if (answer.status === "unavailable") return <Unavailable title={games} text={unavailable} />;
  const { value, status } = answer;
  return value.status === "offered" ? (
    // Another game is another page, also for what the visitor chose here.
    <GamePage key={value.game.id} game={value.game} isOutdated={status === "outdated"} />
  ) : (
    <WithdrawnGame key={value.game.id} game={value.game} />
  );
}

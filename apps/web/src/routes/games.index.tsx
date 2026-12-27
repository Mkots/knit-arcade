import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { z } from "zod";

import { Unavailable } from "../features/app-shell/unavailable.tsx";
import { Catalog } from "../features/game-catalog/catalog.tsx";
import { getGames } from "../features/game-catalog/get-catalog.ts";
import { textsIn, useTexts } from "../features/language/texts.ts";
import { describeListedPage } from "../features/search-engines/describe-page.ts";
import { describeFreshness } from "../public-page.ts";
import { catalogTexts } from "../texts/games.ts";
import { headTexts } from "../texts/heads.ts";
import { destinationTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/games/")({
  validateSearch: z.object({ category: z.string().optional().catch(undefined) }),
  loader: async ({ context }) => {
    const answer = await getGames({ data: context.language });
    describeFreshness(answer.status);
    return answer;
  },
  head: ({ match: { context } }) =>
    describeListedPage(context, {
      path: "/games",
      name: textsIn(destinationTexts, context.language).games,
      description: textsIn(headTexts, context.language).gamesDescription,
    }),
  component: Page,
});

function Page(): ReactElement {
  const answer = Route.useLoaderData();
  const { category } = Route.useSearch();
  const { unavailable } = useTexts(catalogTexts);
  const { games } = useTexts(destinationTexts);
  if (answer.status === "missing" || answer.status === "unavailable") {
    return <Unavailable title={games} text={unavailable} />;
  }
  return (
    <Catalog
      list={answer.value}
      chosenCategory={category}
      isOutdated={answer.status === "outdated"}
    />
  );
}

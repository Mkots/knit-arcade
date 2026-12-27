import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { z } from "zod";

import { describePage } from "../features/app-shell/page-title.ts";
import { Catalog } from "../features/game-catalog/catalog.tsx";
import { getGames } from "../features/game-catalog/get-catalog.ts";
import { Unavailable } from "../features/game-catalog/unavailable.tsx";
import { textsIn, useTexts } from "../features/language/texts.ts";
import { describeFreshness } from "../public-page.ts";
import { catalogTexts } from "../texts/games.ts";
import { destinationTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/games/")({
  validateSearch: z.object({ category: z.string().optional().catch(undefined) }),
  loader: async ({ context }) => {
    const answer = await getGames({ data: context.language });
    describeFreshness(answer.status);
    return answer;
  },
  head: ({ match: { context } }) =>
    describePage(context.language, textsIn(destinationTexts, context.language).games),
  component: Page,
});

function Page(): ReactElement {
  const answer = Route.useLoaderData();
  const { category } = Route.useSearch();
  const { unavailable } = useTexts(catalogTexts);
  if (answer.status === "missing" || answer.status === "unavailable") {
    return <Unavailable text={unavailable} />;
  }
  return (
    <Catalog
      list={answer.value}
      chosenCategory={category}
      isOutdated={answer.status === "outdated"}
    />
  );
}

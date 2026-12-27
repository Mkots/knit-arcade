import { createFileRoute, notFound } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { z } from "zod";

import { describePage } from "../features/app-shell/page-title.ts";
import { getGames } from "../features/game-catalog/get-catalog.ts";
import { textsIn } from "../features/language/texts.ts";
import { loadRankings } from "../features/leaderboards/ranking-queries.ts";
import { RankingsPage } from "../features/leaderboards/rankings-page.tsx";
import { describeListedPage } from "../features/search-engines/describe-page.ts";
import { hideFromSearch } from "../public-page.ts";
import { rankingsTexts } from "../texts/leaderboards.ts";
import { destinationTexts } from "../texts/shell.ts";

const choiceSchema = z.string().max(100).optional().catch(undefined);

// [impl:leaderboards/fr-018#1]
export const Route = createFileRoute("/rankings")({
  validateSearch: z.object({ game: choiceSchema, season: choiceSchema }),
  loaderDeps: ({ search: { game, season } }) => ({ game, season }),
  loader: async ({ context: { language }, deps }) => {
    const [rankings, catalog] = await Promise.all([
      loadRankings(deps, language),
      getGames({ data: language }),
    ]);
    if (rankings.status === "missing") throw notFound();
    if (rankings.status === "unavailable") hideFromSearch();
    const games = "value" in catalog ? catalog.value.games : [];
    return { rankings, games: games.map(({ id, title }) => ({ id, title })) };
  },
  // The places from before are never shown.
  gcTime: 0,
  // They belong to one moment, and the own one to one player.
  headers: () => ({ "cache-control": "private, no-store" }),
  head: ({ match: { context, search } }) => {
    const { rankings } = textsIn(destinationTexts, context.language);
    if (search.game !== undefined || search.season !== undefined) {
      return describePage(context.language, rankings);
    }
    return describeListedPage(context, {
      path: "/rankings",
      name: rankings,
      description: textsIn(rankingsTexts, context.language).description,
    });
  },
  component: Page,
});

function Page(): ReactElement {
  const { rankings, games } = Route.useLoaderData();
  return <RankingsPage view={Route.useSearch()} initial={rankings} games={games} />;
}

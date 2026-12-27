import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { textsIn } from "../features/language/texts.ts";
import { describeListedPage } from "../features/search-engines/describe-page.ts";
import { loadLists } from "../features/tournaments/requests.ts";
import { TournamentLists } from "../features/tournaments/tournament-list.tsx";
import { headTexts } from "../texts/heads.ts";
import { destinationTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/tournaments/")({
  loader: ({ context: { language } }) => loadLists(language),
  // It says whether the player takes part.
  headers: () => ({ "cache-control": "private, no-store" }),
  head: ({ match: { context } }) =>
    describeListedPage(context, {
      path: "/tournaments",
      name: textsIn(destinationTexts, context.language).tournaments,
      description: textsIn(headTexts, context.language).tournamentsDescription,
    }),
  component: Page,
});

function Page(): ReactElement {
  return <TournamentLists initial={Route.useLoaderData()} />;
}

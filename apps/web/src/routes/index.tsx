import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { textsIn } from "../features/language/texts.ts";
import { DayOfPlayer } from "../features/lobby/day-of-player.ts";
import { Lobby } from "../features/lobby/lobby.tsx";
import { getApiUrl } from "../features/platform-status/get-api-url.ts";
import { getLobby } from "../features/public-content/get-content.ts";
import { describeListedPage } from "../features/search-engines/describe-page.ts";
import { describeFreshness } from "../public-page.ts";
import { headTexts } from "../texts/heads.ts";

export const Route = createFileRoute("/")({
  loader: async ({ context }) => {
    const [apiUrl, { lobby, status }] = await Promise.all([
      getApiUrl(),
      getLobby({ data: context.language }),
    ]);
    describeFreshness(status);
    if (lobby.daily !== undefined) await DayOfPlayer.preload?.();
    return { apiUrl, lobby };
  },
  // An open page keeps its announcements, and everybody who comes back gets those of that moment.
  staleTime: Infinity,
  gcTime: 0,
  head: ({ match: { context } }) =>
    describeListedPage(context, {
      path: "/",
      description: textsIn(headTexts, context.language).lobbyDescription,
      structured: { type: "WebSite" },
    }),
  component: StartPage,
});

function StartPage(): ReactElement {
  return <Lobby {...Route.useLoaderData()} />;
}

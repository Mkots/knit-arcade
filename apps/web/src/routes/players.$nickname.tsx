import { MAX_TOURNAMENT_PAGES } from "@knit-arcade/contracts";
import { createFileRoute, notFound } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { z } from "zod";

import { accountRoute } from "../features/account/account-route.ts";
import { Unavailable } from "../features/app-shell/unavailable.tsx";
import { textsIn, useTexts } from "../features/language/texts.ts";
import { getPublicProfile } from "../features/player-profile/get-profile.ts";
import { PublicProfilePage, WaitingProfile } from "../features/player-profile/public-profile.tsx";
import { describeFreshness } from "../public-page.ts";
import { headTexts } from "../texts/heads.ts";
import { publicProfileTexts } from "../texts/player-profile.ts";

const PLACEHOLDER_AFTER_MS = 200;

export const Route = createFileRoute("/players/$nickname")({
  validateSearch: z.object({
    page: z.int().min(2).max(MAX_TOURNAMENT_PAGES).optional().catch(undefined),
  }),
  loaderDeps: ({ search: { page } }) => ({ page: page ?? 1 }),
  loader: async ({ context: { language }, params: { nickname }, deps: { page } }) => {
    const answer = await getPublicProfile({ data: { nickname, page, language } });
    if (answer.status === "missing") throw notFound();
    if (answer.status === "unavailable") describeFreshness(answer.status);
    return answer;
  },
  // A profile from before is never shown, because a block or another look counts at once.
  gcTime: 0,
  pendingMs: PLACEHOLDER_AFTER_MS,
  pendingMinMs: 0,
  pendingComponent: WaitingProfile,
  headers: accountRoute.headers,
  // [impl:player-profile/fr-014#1]
  head: ({ loaderData, match: { context } }) =>
    accountRoute.describe(
      context.language,
      loaderData?.status === "current"
        ? loaderData.profile.nickname
        : textsIn(headTexts, context.language).player,
    ),
  component: Page,
});

function Page(): ReactElement {
  const answer = Route.useLoaderData();
  const { player } = useTexts(headTexts);
  const { unavailable } = useTexts(publicProfileTexts);
  if (answer.status === "unavailable") {
    return <Unavailable title={player} text={unavailable} />;
  }
  return <PublicProfilePage profile={answer.profile} />;
}

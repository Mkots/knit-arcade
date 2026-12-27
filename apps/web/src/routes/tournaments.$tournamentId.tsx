import type { Tournament } from "@knit-arcade/contracts";
import { createFileRoute, notFound } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { z } from "zod";

import { describePage } from "../features/app-shell/page-title.ts";
import { Unavailable } from "../features/app-shell/unavailable.tsx";
import { formatsFor } from "../features/language/formats.ts";
import type { Language } from "../features/language/languages.ts";
import { textsIn, useTexts } from "../features/language/texts.ts";
import { describeListedPage } from "../features/search-engines/describe-page.ts";
import { getTournament } from "../features/tournaments/requests.ts";
import { TournamentPage } from "../features/tournaments/tournament-page.tsx";
import { describeAmount } from "../features/wallet/amounts.ts";
import { describeFreshness, hideFromSearch } from "../public-page.ts";
import { headTexts } from "../texts/heads.ts";
import { tournamentPageTexts } from "../texts/tournaments.ts";

const idSchema = z.uuid();

/** Only what somebody can still take part in. */
const isListed = ({ state }: Tournament): boolean => state === "scheduled" || state === "running";

export const Route = createFileRoute("/tournaments/$tournamentId")({
  loader: async ({ context: { language }, params }) => {
    const id = idSchema.safeParse(params.tournamentId);
    if (!id.success) throw notFound();
    const answer = await getTournament({ data: { tournamentId: id.data, language } });
    if (answer.status === "missing") throw notFound();
    if (answer.status === "unavailable") describeFreshness(answer.status);
    else if (!isListed(answer.tournament)) hideFromSearch();
    return answer;
  },
  // The standings from before are never shown.
  gcTime: 0,
  headers: () => ({ "cache-control": "private, no-store" }),
  head: ({ loaderData, match: { context } }) => {
    const { language } = context;
    if (loaderData?.status !== "current") {
      return describePage(language, textsIn(headTexts, language).tournament);
    }
    const { tournament } = loaderData;
    if (!isListed(tournament)) return describePage(language, tournament.name);
    return describeListedPage(context, {
      path: `/tournaments/${tournament.id}`,
      name: tournament.name,
      description: describeTournament(tournament, language),
      ...(tournament.picture !== null && { picture: tournament.picture }),
    });
  },
  component: Page,
});

function describeTournament(tournament: Tournament, language: Language): string {
  const { games, entryBeads, startsAt, endsAt } = tournament;
  const { instant } = formatsFor(language);
  return textsIn(headTexts, language).tournamentDescription(
    games.map(({ title }) => title).join(", "),
    describeAmount(entryBeads, "beads", language),
    instant(new Date(startsAt), "UTC"),
    instant(new Date(endsAt), "UTC"),
  );
}

function Page(): ReactElement {
  const answer = Route.useLoaderData();
  const { tournament } = useTexts(headTexts);
  const { unavailable } = useTexts(tournamentPageTexts);
  if (answer.status !== "current") {
    return <Unavailable title={tournament} text={unavailable} />;
  }
  // Another tournament is another page.
  return <TournamentPage key={answer.tournament.id} initial={answer.tournament} />;
}

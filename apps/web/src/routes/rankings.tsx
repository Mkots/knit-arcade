import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { NotOpenYet } from "../features/app-shell/not-open-yet.tsx";
import { textsIn, useTexts } from "../features/language/texts.ts";
import { describeListedPage } from "../features/search-engines/describe-page.ts";
import { seasonTexts } from "../texts/season.ts";
import { destinationTexts, pageTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/rankings")({
  head: ({ match: { context } }) =>
    describeListedPage(context, {
      path: "/rankings",
      name: textsIn(destinationTexts, context.language).rankings,
      description: textsIn(pageTexts, context.language).notOpenYet,
    }),
  component: RankingsPage,
});

function RankingsPage(): ReactElement {
  const texts = useTexts(seasonTexts);
  return (
    <div className="flex flex-col items-start gap-6">
      <NotOpenYet part="rankings" />
      <Link to="/season" className="inline-flex min-h-11 items-center underline">
        {texts.toSeason}
      </Link>
    </div>
  );
}

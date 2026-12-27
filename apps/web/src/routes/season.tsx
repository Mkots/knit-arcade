import type { SeasonAnswer } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useLoaderData } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { describePage } from "../features/app-shell/page-title.ts";
import { Unavailable } from "../features/app-shell/unavailable.tsx";
import { formatsFor } from "../features/language/formats.ts";
import type { Language } from "../features/language/languages.ts";
import { textsIn, useLanguage, useTexts } from "../features/language/texts.ts";
import { describeListedPage } from "../features/search-engines/describe-page.ts";
import { PastSeasons } from "../features/season/past-seasons.tsx";
import { RunningSeason } from "../features/season/running-season.tsx";
import { loadSeason, seasonQuery } from "../features/season/season-query.ts";
import { headTexts } from "../texts/heads.ts";
import { seasonTexts } from "../texts/season.ts";

export const Route = createFileRoute("/season")({
  loader: ({ context }) => loadSeason(context.language),
  // [impl:seasons/fr-021#1]
  head: ({ loaderData, match: { context } }) => {
    if (loaderData?.status !== "current") {
      return describePage(context.language, textsIn(headTexts, context.language).season);
    }
    return describeListedPage(context, {
      path: "/season",
      ...describeSeason(context.language, loaderData.answer),
    });
  },
  component: SeasonPage,
});

function describeSeason(language: Language, { season }: SeasonAnswer) {
  const formats = formatsFor(language);
  // The end is excluded, so the last day is the one before it.
  const lastDay = new Date(Date.parse(season.endsAt) - 1).toISOString().slice(0, 10);
  return {
    name: season.name ?? formats.season(season.id),
    description: textsIn(headTexts, language).seasonDescription(formats.date(lastDay)),
  };
}

function SeasonPage(): ReactElement {
  const { season: title } = useTexts(headTexts);
  const { unavailable } = useTexts(seasonTexts);
  const loaded = Route.useLoaderData();
  const initial = loaded.status === "current" ? loaded.answer : undefined;
  const visitor = useLoaderData({ from: "__root__", select: (data) => data.visitor });
  // The section asks. This only looks at its answer.
  const { data } = useQuery({ ...seasonQuery(useLanguage()), enabled: false });
  if (loaded.status === "unavailable") {
    return <Unavailable title={title} text={unavailable} />;
  }
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold">{title}</h1>
      <RunningSeason initial={initial} />
      <PastSeasons visitor={visitor} previous={(data ?? initial)?.previous} />
    </div>
  );
}

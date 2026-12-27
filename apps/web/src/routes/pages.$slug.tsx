import { createFileRoute, notFound } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { describePage } from "../features/app-shell/page-title.ts";
import { Unavailable } from "../features/app-shell/unavailable.tsx";
import { Article } from "../features/editorial-pages/article.tsx";
import { textsIn, useTexts } from "../features/language/texts.ts";
import { getEditorialPage } from "../features/public-content/get-content.ts";
import { describeListedPage } from "../features/search-engines/describe-page.ts";
import { describeFreshness } from "../public-page.ts";
import { editorialTexts } from "../texts/editorial.ts";
import { headTexts } from "../texts/heads.ts";

export const Route = createFileRoute("/pages/$slug")({
  loader: async ({ context: { language }, params: { slug } }) => {
    const answer = await getEditorialPage({ data: { slug, language } });
    if (answer.status === "missing") throw notFound();
    // Nobody knows whether there is such a page, so it is not missing.
    describeFreshness(answer.status);
    return answer;
  },
  head: ({ loaderData, match: { context } }) => {
    if (loaderData === undefined || loaderData.status === "unavailable") {
      return describePage(context.language, textsIn(headTexts, context.language).about);
    }
    const { slug, title, description, updatedAt } = loaderData.value;
    return describeListedPage(context, {
      path: `/pages/${slug}`,
      name: title,
      description,
      structured: { type: "WebPage", updatedAt },
    });
  },
  component: Page,
});

function Page(): ReactElement {
  const answer = Route.useLoaderData();
  const { about } = useTexts(headTexts);
  const { unavailable } = useTexts(editorialTexts);
  if (answer.status === "unavailable") {
    return <Unavailable title={about} text={unavailable} />;
  }
  return <Article page={answer.value} isOutdated={answer.status === "outdated"} />;
}

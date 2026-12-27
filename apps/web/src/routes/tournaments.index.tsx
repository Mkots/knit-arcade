import { createFileRoute } from "@tanstack/react-router";

import { NotOpenYet } from "../features/app-shell/not-open-yet.tsx";
import { textsIn } from "../features/language/texts.ts";
import { describeListedPage } from "../features/search-engines/describe-page.ts";
import { destinationTexts, pageTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/tournaments/")({
  head: ({ match: { context } }) =>
    describeListedPage(context, {
      path: "/tournaments",
      name: textsIn(destinationTexts, context.language).tournaments,
      description: textsIn(pageTexts, context.language).notOpenYet,
    }),
  component: () => <NotOpenYet part="tournaments" />,
});

import { createFileRoute } from "@tanstack/react-router";

import { NotOpenYet } from "../features/app-shell/not-open-yet.tsx";
import { describePage } from "../features/app-shell/page-title.ts";
import { textsIn } from "../features/language/texts.ts";
import { destinationTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/tournaments/")({
  head: ({ match: { context } }) =>
    describePage(context.language, textsIn(destinationTexts, context.language).tournaments),
  component: () => <NotOpenYet part="tournaments" />,
});

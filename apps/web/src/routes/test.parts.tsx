import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod";

import { describePage } from "../features/app-shell/page-title.ts";
import { textsIn } from "../features/language/texts.ts";
import { SharedParts } from "../features/test-parts/shared-parts.tsx";
import { testPartsTexts } from "../texts/test-parts.ts";

/** Shows every shared part, so that the tests see it as visitors do. Only with the setting for it. */
export const Route = createFileRoute("/test/parts")({
  validateSearch: z.object({ scarfs: z.enum(["red"]).optional() }),
  beforeLoad: ({ context }) => {
    if (!context.testPages) throw notFound();
  },
  head: ({ match: { context } }) =>
    describePage(context.language, textsIn(testPartsTexts, context.language).title),
  component: SharedParts,
});

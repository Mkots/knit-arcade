import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { loadVisitor } from "../features/account/account-query.ts";
import { describePage } from "../features/app-shell/page-title.ts";
import { textsIn, useTexts } from "../features/language/texts.ts";
import { ProgressOfPlayer } from "../features/progression/progress-page.tsx";
import { loadProgression } from "../features/progression/progression-queries.ts";
import { progressTexts } from "../texts/progression.ts";
import { destinationTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/progress")({
  loader: async ({ context: { language } }) => {
    const visitor = await loadVisitor();
    // Nobody is asked for the progress of a guest.
    if (visitor.status === "known" && visitor.account === null) return { isGuest: true } as const;
    return { isGuest: false, progression: await loadProgression(language) } as const;
  },
  // The progress belongs to one player.
  headers: () => ({ "cache-control": "private, no-store" }),
  head: ({ match: { context } }) =>
    describePage(context.language, textsIn(destinationTexts, context.language).progress),
  component: Page,
});

function Page(): ReactElement {
  const names = useTexts(destinationTexts);
  const texts = useTexts(progressTexts);
  const data = Route.useLoaderData();
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold">{names.progress}</h1>
      <p className="max-w-[70ch]">{texts.introduction}</p>
      {data.isGuest ? <GuestPart /> : <ProgressOfPlayer initial={data.progression} />}
    </div>
  );
}

function GuestPart(): ReactElement {
  const texts = useTexts(progressTexts);
  const className = "inline-flex min-h-11 items-center underline";
  return (
    <>
      <p className="max-w-[70ch]">{texts.guest}</p>
      <p className="flex flex-wrap gap-x-6">
        <Link to="/sign-in" search={{ to: "/progress" }} className={className}>
          {texts.signIn}
        </Link>
        <Link to="/register" search={{ to: "/progress" }} className={className}>
          {texts.register}
        </Link>
      </p>
    </>
  );
}

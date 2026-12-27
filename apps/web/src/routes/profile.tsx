import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { loadVisitor } from "../features/account/account-query.ts";
import { accountRoute } from "../features/account/account-route.ts";
import { textsIn, useTexts } from "../features/language/texts.ts";
import { AppearanceEditor } from "../features/player-profile/appearance-editor.tsx";
import { loadOwnProfile } from "../features/player-profile/get-profile.ts";
import { GuestProfile } from "../features/player-profile/guest-profile.tsx";
import { destinationTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/profile")({
  loader: async ({ context: { language } }) => {
    const visitor = await loadVisitor();
    if (visitor.status === "known" && visitor.account === null) return { isGuest: true } as const;
    return { isGuest: false, profile: await loadOwnProfile(language) } as const;
  },
  headers: accountRoute.headers,
  head: ({ match: { context } }) =>
    accountRoute.describe(context.language, textsIn(destinationTexts, context.language).profile),
  component: Page,
});

function Page(): ReactElement {
  const answer = Route.useLoaderData();
  const names = useTexts(destinationTexts);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{names.profile}</h1>
      {answer.isGuest ? <GuestProfile /> : <AppearanceEditor initial={answer.profile} />}
    </div>
  );
}

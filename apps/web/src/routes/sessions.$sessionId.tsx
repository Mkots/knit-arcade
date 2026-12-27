import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { accountRoute } from "../features/account/account-route.ts";
import { requirePlayer } from "../features/account/require-player.ts";
import { SessionPage } from "../features/game-sessions/session-page.tsx";
import { textsIn } from "../features/language/texts.ts";
import { headTexts } from "../texts/heads.ts";

export const Route = createFileRoute("/sessions/$sessionId")({
  loader: ({ params: { sessionId } }) => requirePlayer(`/sessions/${sessionId}`),
  headers: accountRoute.headers,
  head: ({ match: { context } }) =>
    accountRoute.describe(context.language, textsIn(headTexts, context.language).session),
  component: Page,
});

function Page(): ReactElement {
  return <SessionPage id={Route.useParams().sessionId} />;
}

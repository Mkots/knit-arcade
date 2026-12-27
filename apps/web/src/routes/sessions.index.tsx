import { createFileRoute } from "@tanstack/react-router";

import { accountRoute } from "../features/account/account-route.ts";
import { requirePlayer } from "../features/account/require-player.ts";
import { SessionHistory } from "../features/game-sessions/session-history.tsx";
import { textsIn } from "../features/language/texts.ts";
import { headTexts } from "../texts/heads.ts";

export const Route = createFileRoute("/sessions/")({
  loader: () => requirePlayer("/sessions"),
  headers: accountRoute.headers,
  head: ({ match: { context } }) =>
    accountRoute.describe(context.language, textsIn(headTexts, context.language).sessions),
  component: SessionHistory,
});

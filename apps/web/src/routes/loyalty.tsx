import { createFileRoute } from "@tanstack/react-router";

import { accountRoute } from "../features/account/account-route.ts";
import { requirePlayer } from "../features/account/require-player.ts";
import { textsIn } from "../features/language/texts.ts";
import { LoyaltyPage } from "../features/loyalty/loyalty-page.tsx";
import { loyaltyTexts } from "../texts/loyalty.ts";

export const Route = createFileRoute("/loyalty")({
  loader: () => requirePlayer("/loyalty"),
  headers: accountRoute.headers,
  head: ({ match: { context } }) =>
    accountRoute.describe(context.language, textsIn(loyaltyTexts, context.language).title),
  component: LoyaltyPage,
});

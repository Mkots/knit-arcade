import { createFileRoute } from "@tanstack/react-router";

import { accountRoute } from "../features/account/account-route.ts";
import { ConfirmEmailPage } from "../features/account/confirm-email-page.tsx";
import { textsIn } from "../features/language/texts.ts";
import { confirmEmailTexts } from "../texts/account.ts";

export const Route = createFileRoute("/confirm-email")({
  headers: accountRoute.headers,
  head: ({ match: { context } }) =>
    accountRoute.describe(context.language, textsIn(confirmEmailTexts, context.language).title),
  component: ConfirmEmailPage,
});

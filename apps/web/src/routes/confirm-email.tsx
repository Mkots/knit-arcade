import { createFileRoute } from "@tanstack/react-router";

import { accountRoute } from "../features/account/account-route.ts";
import { ConfirmEmailPage } from "../features/account/confirm-email-page.tsx";
import { textsIn } from "../features/language/texts.ts";
import { headTexts } from "../texts/heads.ts";

export const Route = createFileRoute("/confirm-email")({
  headers: accountRoute.headers,
  head: ({ match: { context } }) =>
    accountRoute.describe(context.language, textsIn(headTexts, context.language).confirmEmail),
  component: ConfirmEmailPage,
});

import { createFileRoute } from "@tanstack/react-router";

import { accountRoute } from "../features/account/account-route.ts";
import { ResetPasswordPage } from "../features/account/reset-password-forms.tsx";
import { textsIn } from "../features/language/texts.ts";
import { resetPasswordTexts } from "../texts/account.ts";

export const Route = createFileRoute("/reset-password")({
  headers: accountRoute.headers,
  head: ({ match: { context } }) =>
    accountRoute.describe(context.language, textsIn(resetPasswordTexts, context.language).title),
  component: ResetPasswordPage,
});

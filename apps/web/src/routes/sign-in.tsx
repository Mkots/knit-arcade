import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { accountRoute, returnSearchSchema } from "../features/account/account-route.ts";
import { SignInForm } from "../features/account/sign-in-form.tsx";
import { textsIn } from "../features/language/texts.ts";
import { signInTexts } from "../texts/account.ts";

export const Route = createFileRoute("/sign-in")({
  validateSearch: returnSearchSchema,
  headers: accountRoute.headers,
  head: ({ match: { context } }) =>
    accountRoute.describe(context.language, textsIn(signInTexts, context.language).title),
  component: Page,
});

function Page(): ReactElement {
  return <SignInForm to={Route.useSearch().to} />;
}

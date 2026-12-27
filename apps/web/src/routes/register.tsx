import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { accountRoute, returnSearchSchema } from "../features/account/account-route.ts";
import { RegisterForm } from "../features/account/register-form.tsx";
import { textsIn } from "../features/language/texts.ts";
import { headTexts } from "../texts/heads.ts";

export const Route = createFileRoute("/register")({
  validateSearch: returnSearchSchema,
  headers: accountRoute.headers,
  head: ({ match: { context } }) =>
    accountRoute.describe(context.language, textsIn(headTexts, context.language).register),
  component: Page,
});

function Page(): ReactElement {
  return <RegisterForm to={Route.useSearch().to} />;
}

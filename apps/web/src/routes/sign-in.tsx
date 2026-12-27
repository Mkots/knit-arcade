import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { accountRoute, returnSearchSchema } from "../features/account/account-route.ts";
import { SignInForm } from "../features/account/sign-in-form.tsx";
import { texts } from "../features/account/texts.en.ts";

export const Route = createFileRoute("/sign-in")({
  validateSearch: returnSearchSchema,
  headers: accountRoute.headers,
  head: () => accountRoute.describe(texts.signIn.title),
  component: Page,
});

function Page(): ReactElement {
  return <SignInForm to={Route.useSearch().to} />;
}

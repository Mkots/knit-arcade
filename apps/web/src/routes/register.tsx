import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { accountRoute, returnSearchSchema } from "../features/account/account-route.ts";
import { RegisterForm } from "../features/account/register-form.tsx";
import { texts } from "../features/account/texts.en.ts";

export const Route = createFileRoute("/register")({
  validateSearch: returnSearchSchema,
  headers: accountRoute.headers,
  head: () => accountRoute.describe(texts.register.title),
  component: Page,
});

function Page(): ReactElement {
  return <RegisterForm to={Route.useSearch().to} />;
}

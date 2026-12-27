import { createFileRoute, redirect } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { AccountPage } from "../features/account/account-page.tsx";
import { loadVisitor } from "../features/account/account-query.ts";
import { accountRoute } from "../features/account/account-route.ts";
import { textsIn } from "../features/language/texts.ts";
import { accountTexts } from "../texts/account.ts";

export const Route = createFileRoute("/account")({
  loader: async () => {
    const visitor = await loadVisitor();
    if (visitor.status === "known" && visitor.account === null) {
      throw redirect({ to: "/sign-in", search: { to: "/account" } });
    }
    return visitor;
  },
  headers: accountRoute.headers,
  head: ({ match: { context } }) =>
    accountRoute.describe(context.language, textsIn(accountTexts, context.language).title),
  component: Page,
});

function Page(): ReactElement {
  return <AccountPage visitor={Route.useLoaderData()} />;
}

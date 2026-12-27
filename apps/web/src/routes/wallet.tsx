import { currencySchema } from "@knit-arcade/contracts";
import { createFileRoute, redirect } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { z } from "zod";

import { loadVisitor } from "../features/account/account-query.ts";
import { accountRoute } from "../features/account/account-route.ts";
import { textsIn } from "../features/language/texts.ts";
import { WalletPage } from "../features/wallet/wallet-page.tsx";
import { destinationTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/wallet")({
  validateSearch: z.object({ currency: currencySchema.optional().catch(undefined) }),
  loader: async () => {
    const visitor = await loadVisitor();
    if (visitor.status === "known" && visitor.account === null) {
      throw redirect({ to: "/sign-in", search: { to: "/wallet" } });
    }
  },
  headers: accountRoute.headers,
  head: ({ match: { context } }) =>
    accountRoute.describe(context.language, textsIn(destinationTexts, context.language).wallet),
  component: Page,
});

function Page(): ReactElement {
  return <WalletPage currency={Route.useSearch({ select: ({ currency }) => currency })} />;
}

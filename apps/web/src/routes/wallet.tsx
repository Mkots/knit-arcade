import { currencySchema } from "@knit-arcade/contracts";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { z } from "zod";

import { accountRoute } from "../features/account/account-route.ts";
import { requirePlayer } from "../features/account/require-player.ts";
import { textsIn } from "../features/language/texts.ts";
import { WalletPage } from "../features/wallet/wallet-page.tsx";
import { destinationTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/wallet")({
  validateSearch: z.object({ currency: currencySchema.optional().catch(undefined) }),
  loader: () => requirePlayer("/wallet"),
  headers: accountRoute.headers,
  head: ({ match: { context } }) =>
    accountRoute.describe(context.language, textsIn(destinationTexts, context.language).wallet),
  component: Page,
});

function Page(): ReactElement {
  return <WalletPage currency={Route.useSearch({ select: ({ currency }) => currency })} />;
}

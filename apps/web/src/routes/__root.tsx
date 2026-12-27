import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { loadVisitor } from "../features/account/account-query.ts";
import { AppShell } from "../features/app-shell/app-shell.tsx";
import { describeSettings } from "../features/error-reports/browser.ts";
import { getReportSettings } from "../features/error-reports/get-report-settings.ts";
import type { Language } from "../features/language/languages.ts";
import { textsIn, useLanguage } from "../features/language/texts.ts";
import { FirstFrame } from "../features/preferences/first-frame.tsx";
import { loadWallet } from "../features/wallet/wallet-query.ts";
import { TEST_PAGES } from "../page-settings.ts";
import { shellTexts } from "../texts/shell.ts";

import styles from "../styles.css?url";

interface PageContext {
  /** The language of the address. */
  readonly language: Language;
  /** Whether the pages and the language for tests exist. */
  readonly testPages: boolean;
}

export const Route = createRootRouteWithContext<PageContext>()({
  loader: async () => {
    const [reports, visitor, wallet] = await Promise.all([
      getReportSettings(),
      loadVisitor(),
      loadWallet(),
    ]);
    return { reports, visitor, wallet };
  },
  // The settings do not change while a page is open, and a change of the player loads a new one.
  staleTime: Infinity,
  head: ({ loaderData, match: { context } }) => {
    const texts = textsIn(shellTexts, context.language);
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { title: texts.brand },
        { name: "description", content: texts.description },
        ...describeSettings(loaderData?.reports),
        ...(context.testPages ? [{ name: TEST_PAGES, content: "true" }] : []),
      ],
      links: [{ rel: "stylesheet", href: styles }],
    };
  },
  component: RootDocument,
});

function RootDocument(): ReactElement {
  return (
    // The script for the first frame adds attributes that the server does not know.
    <html lang={useLanguage()} suppressHydrationWarning>
      <head>
        <FirstFrame />
        <HeadContent />
      </head>
      <body>
        <AppShell
          visitor={Route.useLoaderData({ select: ({ visitor }) => visitor })}
          wallet={Route.useLoaderData({ select: ({ wallet }) => wallet })}
        >
          <Outlet />
        </AppShell>
        <Scripts />
      </body>
    </html>
  );
}

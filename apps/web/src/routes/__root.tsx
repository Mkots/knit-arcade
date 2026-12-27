import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { loadVisitor } from "../features/account/account-query.ts";
import { AppShell } from "../features/app-shell/app-shell.tsx";
import { loadBoosters } from "../features/calendar/calendar-queries.ts";
import { FooterLinks } from "../features/editorial-pages/footer-links.tsx";
import { describeSettings } from "../features/error-reports/browser.ts";
import { getReportSettings } from "../features/error-reports/get-report-settings.ts";
import type { Language } from "../features/language/languages.ts";
import { textsIn, useLanguage } from "../features/language/texts.ts";
import { FirstFrame } from "../features/preferences/first-frame.tsx";
import { getSite } from "../features/public-content/get-content.ts";
import { describeSharing } from "../features/search-engines/describe-page.ts";
import { loadWallet } from "../features/wallet/wallet-query.ts";
import { TEST_PAGES } from "../page-settings.ts";
import { keepPrivate } from "../public-page.ts";
import { shellTexts } from "../texts/shell.ts";

import styles from "../styles.css?url";

interface PageContext {
  /** The language of the address. */
  readonly language: Language;
  /** Where the platform is, for addresses that others read. */
  readonly origin: string;
  /** Whether the pages and the language for tests exist. */
  readonly testPages: boolean;
}

export const Route = createRootRouteWithContext<PageContext>()({
  loader: async ({ context }) => {
    const [reports, visitor, wallet, boosters, { site, isCurrent }] = await Promise.all([
      getReportSettings(),
      loadVisitor(),
      loadWallet(),
      loadBoosters(),
      getSite({ data: context.language }),
    ]);
    if (!isCurrent) keepPrivate();
    return { reports, visitor, wallet, boosters, site };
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
        ...describeSharing(context, loaderData?.site?.shareImage),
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
          boosters={Route.useLoaderData({ select: ({ boosters }) => boosters })}
          footer={<Footer />}
        >
          <Outlet />
        </AppShell>
        <Scripts />
      </body>
    </html>
  );
}

function Footer(): ReactElement | null {
  const site = Route.useLoaderData({ select: ({ site: information }) => information });
  if (site === undefined || site.pages.length === 0) return null;
  return (
    <footer>
      <FooterLinks pages={site.pages} />
    </footer>
  );
}

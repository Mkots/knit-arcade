import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { describeSettings } from "../features/error-reports/browser.ts";
import { getReportSettings } from "../features/error-reports/get-report-settings.ts";

import styles from "../styles.css?url";

export const Route = createRootRoute({
  loader: () => getReportSettings(),
  // The settings do not change while a page is open.
  staleTime: Infinity,
  head: ({ loaderData }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Knit Arcade" },
      { name: "description", content: "A cozy arcade of small games, knitted by hand." },
      ...describeSettings(loaderData),
    ],
    links: [{ rel: "stylesheet", href: styles }],
  }),
  component: RootDocument,
});

function RootDocument(): ReactElement {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}

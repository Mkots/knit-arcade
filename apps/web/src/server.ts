import {
  createStartHandler,
  defaultStreamHandler,
  defineHandlerCallback,
} from "@tanstack/react-start/server";
import { createServerEntry } from "@tanstack/react-start/server-entry";

import { readWebConfig } from "./config.server.ts";
import {
  decideCaching,
  hideVisitor,
  SHARED_SECONDS_HEADER,
} from "./features/caching/cache-policy.ts";
import { compressPage } from "./features/compression/compress-page.server.ts";
import { startServerReports } from "./features/error-reports/server.ts";
import { hasSessionCookie } from "./features/gateway/session-cookie.server.ts";
import { isListed } from "./features/search-engines/listing.ts";

// An invalid configuration stops the server here, and not at the first request.
const { reports } = readWebConfig();
startServerReports(reports);

const render = createStartHandler(
  defineHandlerCallback((context) => {
    const { matches } = context.router.state;
    // The router shows the page for errors and says nothing about the cause.
    for (const { status, error } of matches) {
      if (status === "error") console.error("Error while loading a page", error);
    }
    // No page may cover the platform with something else.
    context.responseHeaders.set("content-security-policy", "frame-ancestors 'none'");
    const page = matches.at(-1);
    if (page === undefined || !isListed(page.routeId, page.search)) {
      context.responseHeaders.set("x-robots-tag", "noindex");
    }
    return defaultStreamHandler(context);
  }),
);

/** What holds for every answer, whichever page or address gave it. */
const fetch: typeof render = async (request, options) => {
  const hasSession = hasSessionCookie(request.headers.get("cookie"));
  const response = await render(hideVisitor(request, hasSession), options);
  const { status, statusText } = response;
  const headers = new Headers(response.headers);
  const sharedSeconds = headers.get(SHARED_SECONDS_HEADER);
  headers.delete(SHARED_SECONDS_HEADER);
  const caching = decideCaching({ hasSession, status, sharedSeconds });
  for (const [name, value] of Object.entries(caching)) headers.set(name, value);
  const isPage = headers.get("content-type")?.startsWith("text/html") === true;
  if (status !== 200 || !isPage) headers.set("x-robots-tag", "noindex");
  return compressPage(request, new Response(response.body, { status, statusText, headers }));
};

export default createServerEntry({ fetch });

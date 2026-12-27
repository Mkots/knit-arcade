import { captureException } from "@sentry/react";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";

import { clearOnPlayerChange, observeGuest } from "./features/account/player-change.ts";
import { PlatformError } from "./features/gateway/ask-platform.ts";
import { addressIn, offeredLanguages, splitAddress } from "./features/language/languages.ts";
import { NotFound } from "./features/not-found.tsx";
import { UnexpectedError } from "./features/unexpected-error.tsx";
import { readPageSettings } from "./page-settings.ts";
import { routeTree } from "./routeTree.gen.ts";

/** Called for each request on the server, so visitors never share a cache. */
export function getRouter() {
  const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError: noticeGuest }),
    mutationCache: new MutationCache({ onError: noticeGuest }),
    defaultOptions: {
      // By default, an action would wait for the connection and be sent when nobody expects it any more.
      mutations: { networkMode: "always", retry: false },
    },
  });
  // The server has many visitors at once, and none of them changes there.
  if (typeof document !== "undefined") clearOnPlayerChange(queryClient);
  const { pathname, origin, testPages } = readPageSettings();
  const offered = offeredLanguages(testPages);
  const { language } = splitAddress(pathname, offered);
  let shownPath: string | undefined;

  const router = createRouter({
    routeTree,
    context: { language, origin, testPages },
    // The routes know nothing about languages, and links keep the one of the page.
    rewrite: {
      input: ({ url }) => {
        url.pathname = splitAddress(url.pathname, offered).path;
        return url;
      },
      output: ({ url }) => {
        url.pathname = addressIn(language, url.pathname);
        return url;
      },
    },
    // A change of the filter in the address leaves the position alone.
    scrollRestoration: ({ location }) => location.pathname !== shownPath || location.hash !== "",
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: UnexpectedError,
    // Only the browser calls this. The boundary keeps the error from the global handlers.
    defaultOnCatch: (error) => void captureException(error),
    Wrap: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
  // The router restores the position first, because it listened before.
  router.subscribe("onRendered", ({ toLocation }) => {
    shownPath = toLocation.pathname;
  });
  return router;
}

/** The session of the player was ended elsewhere, so the open page belongs to nobody any more. */
function noticeGuest(error: Error): void {
  if (error instanceof PlatformError && error.code === "sign_in_required") observeGuest();
}

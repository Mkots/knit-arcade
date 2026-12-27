import { captureException } from "@sentry/react";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";

import { clearOnPlayerChange, observeGuest } from "./features/account/player-change.ts";
import { PlatformError } from "./features/gateway/ask-platform.ts";
import { NotFound } from "./features/not-found.tsx";
import { UnexpectedError } from "./features/unexpected-error.tsx";
import { routeTree } from "./routeTree.gen.ts";

/** Called for each request on the server, so visitors never share a cache. */
export function getRouter() {
  const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError: noticeGuest }),
    mutationCache: new MutationCache({ onError: noticeGuest }),
  });
  // The server has many visitors at once, and none of them changes there.
  if (typeof document !== "undefined") clearOnPlayerChange(queryClient);
  return createRouter({
    routeTree,
    scrollRestoration: true,
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: UnexpectedError,
    // Only the browser calls this. The boundary keeps the error from the global handlers.
    defaultOnCatch: (error) => void captureException(error),
    Wrap: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
}

/** The session of the player was ended elsewhere, so the open page belongs to nobody any more. */
function noticeGuest(error: Error): void {
  if (error instanceof PlatformError && error.code === "sign_in_required") observeGuest();
}

import { captureException } from "@sentry/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";

import { NotFound } from "./features/not-found.tsx";
import { UnexpectedError } from "./features/unexpected-error.tsx";
import { routeTree } from "./routeTree.gen.ts";

/** Called for each request on the server, so visitors never share a cache. */
export function getRouter() {
  const queryClient = new QueryClient();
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

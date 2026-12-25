import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";

import { NotFound } from "./features/not-found.tsx";
import { routeTree } from "./routeTree.gen.ts";

/** Called for each request on the server, so visitors never share a cache. */
export function getRouter() {
  const queryClient = new QueryClient();
  return createRouter({
    routeTree,
    scrollRestoration: true,
    defaultNotFoundComponent: NotFound,
    Wrap: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
}

import { payloadParseSearch, payloadStringifySearch } from "@payloadcms/tanstack-start/shared";
import { createRouter } from "@tanstack/react-router";

import { routeTree } from "./routeTree.gen.ts";

export function getRouter() {
  return createRouter({
    routeTree,
    defaultNotFoundComponent: NotFound,
    parseSearch: payloadParseSearch,
    stringifySearch: payloadStringifySearch,
    scrollRestoration: true,
  });
}

function NotFound() {
  return (
    <main>
      <h1>Page not found</h1>
      <p>
        <a href="/admin">Open the content management</a>
      </p>
    </main>
  );
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}

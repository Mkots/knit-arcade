import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

import { readWebConfig } from "./config.server.ts";

/** The name of the setting in the head of a page. */
export const TEST_PAGES = "test-pages";

interface PageSettings {
  /** The address as the visitor sees it. */
  readonly pathname: string;
  /** Where the platform is. On the server, the settings say it and not the request. */
  readonly origin: string;
  readonly testPages: boolean;
}

/** What the router has to know before it exists, on the server and in the browser. */
export const readPageSettings = createIsomorphicFn()
  .server((): PageSettings => {
    const { webOrigin: origin, testPages } = readWebConfig();
    return { pathname: new URL(getRequest().url).pathname, origin, testPages };
  })
  .client((): PageSettings => ({
    pathname: location.pathname,
    origin: location.origin,
    testPages: document.querySelector(`meta[name="${TEST_PAGES}"]`) !== null,
  }));

import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

import { readWebConfig } from "./config.server.ts";

/** The name of the setting in the head of a page. */
export const TEST_PAGES = "test-pages";

interface PageSettings {
  /** The address as the visitor sees it. */
  readonly pathname: string;
  readonly testPages: boolean;
}

/** What the router has to know before it exists, on the server and in the browser. */
export const readPageSettings = createIsomorphicFn()
  .server((): PageSettings => ({
    pathname: new URL(getRequest().url).pathname,
    testPages: readWebConfig().testPages,
  }))
  .client((): PageSettings => ({
    pathname: location.pathname,
    testPages: document.querySelector(`meta[name="${TEST_PAGES}"]`) !== null,
  }));

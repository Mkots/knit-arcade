import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest, setResponseHeader, setResponseStatus } from "@tanstack/react-start/server";

import { readSessionToken } from "./features/gateway/session-cookie.server.ts";
import type { PublicAnswer } from "./public-copy.server.ts";

const RETRY_SECONDS = 30;

/** Tells the browser how long it may keep a page with this content, and that a page without its content is only a failure. */
export const describeFreshness = createIsomorphicFn()
  .server((status: PublicAnswer<unknown>["status"]) => {
    if (status === "unavailable") {
      setResponseStatus(503);
      setResponseHeader("retry-after", String(RETRY_SECONDS));
    }
    const isForGuests = readSessionToken(getRequest().headers.get("cookie")) === undefined;
    // Without the backend the page is not kept, so that its return is visible at once.
    if (isForGuests && status === "current") {
      setResponseHeader("cache-control", "public, max-age=60");
      // Somebody who signs in gets another page.
      setResponseHeader("vary", "Cookie");
    } else setResponseHeader("cache-control", "private, no-store");
  })
  .client((_status: PublicAnswer<unknown>["status"]) => {});

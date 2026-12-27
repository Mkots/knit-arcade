import { createIsomorphicFn } from "@tanstack/react-start";
import {
  getResponseHeader,
  setResponseHeader,
  setResponseStatus,
} from "@tanstack/react-start/server";

import { MAX_SHARED_SECONDS, SHARED_SECONDS_HEADER } from "./features/caching/cache-policy.ts";
import type { PublicAnswer } from "./public-copy.server.ts";

export const RETRY_SECONDS = 30;

type Status = PublicAnswer<unknown>["status"];

/**
 * Says that others may keep this page, which is the same for every guest, and that a page without its content is only a failure. The
 * shortest time of all that belongs to a page counts. A page whose content ends soon gives its own limit.
 */
export const describeFreshness = createIsomorphicFn()
  .server((status: Status, maxSeconds: number = MAX_SHARED_SECONDS) => {
    if (status === "unavailable") {
      setResponseStatus(503);
      setResponseHeader("retry-after", String(RETRY_SECONDS));
    }
    // Without the backend the page is not kept, so that its return is visible at once.
    shareFor(status === "current" ? maxSeconds : 0);
  })
  .client((_status: Status, _maxSeconds?: number) => {});

/** Says that nobody may keep this page, because a part of it is older than it could be. */
export const keepPrivate = createIsomorphicFn()
  .server(() => shareFor(0))
  .client(() => {});

/** Says that search engines may not list this page, although they may list others of its kind. */
export const hideFromSearch = createIsomorphicFn()
  .server(() => setResponseHeader("x-robots-tag", "noindex"))
  .client(() => {});

function shareFor(seconds: number): void {
  const before = Number(getResponseHeader(SHARED_SECONDS_HEADER) ?? MAX_SHARED_SECONDS);
  setResponseHeader(SHARED_SECONDS_HEADER, String(Math.min(seconds, before)));
}

import { loyaltyGrantsSchema, loyaltySchema } from "@knit-arcade/contracts";
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";

import { loadInTime } from "../app-shell/section.tsx";
import { askPlatform } from "../gateway/ask-platform.ts";

const LOYALTY = "loyalty";
const FIRST_PAGE = "";

/** What counts now, and the forecast. The balance belongs to the wallet, and the booster to the calendar. */
export const loyaltyQuery = queryOptions({
  queryKey: [LOYALTY],
  queryFn: ({ signal }) =>
    loadInTime(
      (limited) => askPlatform("/loyalty", { schema: loyaltySchema, signal: limited }),
      signal,
    ),
  retry: false,
});

export const grantsQuery = infiniteQueryOptions({
  queryKey: [LOYALTY, "grants"],
  queryFn: ({ pageParam, signal }) => {
    const query = pageParam === FIRST_PAGE ? "" : `?${new URLSearchParams({ after: pageParam })}`;
    return loadInTime(
      (limited) =>
        askPlatform(`/loyalty/grants${query}`, { schema: loyaltyGrantsSchema, signal: limited }),
      signal,
    );
  },
  initialPageParam: FIRST_PAGE,
  getNextPageParam: ({ nextAfter }) => nextAfter,
  retry: false,
});

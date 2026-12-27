import {
  type Boosters,
  boostersSchema,
  type Calendar,
  calendarSchema,
  type ReceivedDay,
} from "@knit-arcade/contracts";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { createIsomorphicFn } from "@tanstack/react-start";

import { loadInTime } from "../app-shell/section.tsx";
import { askPlatform } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import { refreshWallet } from "../wallet/wallet-query.ts";
import { readRewardsOnServer } from "./read-rewards.server.ts";

const CALENDAR = "calendar";
const BOOSTERS = "boosters";

export const calendarQuery = (language: Language) =>
  queryOptions({
    queryKey: [CALENDAR, language],
    queryFn: ({ signal }) =>
      loadInTime(
        (limited) =>
          askPlatform(`/calendar?locale=${language}`, { schema: calendarSchema, signal: limited }),
        signal,
      ),
    retry: false,
  });

export const boostersQuery = queryOptions({
  queryKey: [BOOSTERS],
  queryFn: ({ signal }) =>
    loadInTime(
      (limited) => askPlatform("/boosters", { schema: boostersSchema, signal: limited }),
      signal,
    ),
  retry: false,
});

/** What the server could read in time for the first view of the page. */
export interface InitialRewards {
  readonly calendar: Calendar | undefined;
  readonly boosters: Boosters | undefined;
}

/** For the loader of the page. In the browser, the parts of the page ask themselves. */
export const loadRewards = createIsomorphicFn()
  .server((language: Language) => readRewardsOnServer(language))
  .client((_language: Language): Promise<InitialRewards> =>
    Promise.resolve({ calendar: undefined, boosters: undefined }),
  );

/** Shows at once that a day was received. Balances come with the next answer of the platform. */
export function showReceived(
  client: QueryClient,
  language: Language,
  { day, way }: ReceivedDay,
): void {
  client.setQueryData(
    calendarQuery(language).queryKey,
    (calendar) =>
      calendar && {
        ...calendar,
        days: calendar.days.map((each) =>
          each.day === day ? { ...each, state: way, price: null } : each,
        ),
      },
  );
}

/** Reads everything again that a claim or buying back can change. */
export async function refreshRewards(client: QueryClient): Promise<void> {
  await Promise.all([
    client.invalidateQueries({ queryKey: [CALENDAR] }),
    client.invalidateQueries({ queryKey: [BOOSTERS] }),
    refreshWallet(client),
  ]);
}

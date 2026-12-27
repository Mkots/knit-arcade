import { type AchievementList, achievementListSchema } from "@knit-arcade/contracts";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { createIsomorphicFn } from "@tanstack/react-start";

import { loadInTime } from "../app-shell/section.tsx";
import { askPlatform } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import { readAchievementsOnServer } from "./read-achievements.server.ts";

const ACHIEVEMENTS = "achievements";

export const achievementsQuery = (language: Language) =>
  queryOptions({
    queryKey: [ACHIEVEMENTS, language],
    queryFn: ({ signal }) =>
      loadInTime(
        (limited) =>
          askPlatform(`/achievements?locale=${language}`, {
            schema: achievementListSchema,
            signal: limited,
          }),
        signal,
      ),
    retry: false,
  });

/** The achievements with a tier that a session caused. */
export const achievementNewsQuery = (sessionId: string, language: Language) =>
  queryOptions({
    queryKey: ["achievement-news", sessionId, language],
    queryFn: ({ signal }) =>
      askPlatform(
        `/achievements?gameSessionId=${encodeURIComponent(sessionId)}&locale=${language}`,
        { schema: achievementListSchema, signal },
      ),
    retry: false,
  });

/** For the loader of the page. In the browser, the section asks itself. */
export const loadAchievements = createIsomorphicFn()
  .server((language: Language) => readAchievementsOnServer(language))
  .client((_language: Language): Promise<AchievementList | undefined> =>
    Promise.resolve(undefined),
  );

/** Reads the list again after a new tier. */
export async function refreshAchievements(client: QueryClient): Promise<void> {
  await client.invalidateQueries({ queryKey: [ACHIEVEMENTS] });
}

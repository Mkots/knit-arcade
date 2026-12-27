import { MAX_TOURNAMENT_PAGES, type OwnProfile, ownProfileSchema } from "@knit-arcade/contracts";
import { queryOptions } from "@tanstack/react-query";
import { createIsomorphicFn, createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { loadInTime } from "../app-shell/section.tsx";
import { askPlatform } from "../gateway/ask-platform.ts";
import { type Language, offeredLanguages } from "../language/languages.ts";
import { loadPublicProfile, readOwnProfileOnServer } from "./load-profile.server.ts";

export const getPublicProfile = createServerFn({ method: "GET" })
  .validator(
    z.object({
      nickname: z.string().max(100),
      page: z.int().min(1).max(MAX_TOURNAMENT_PAGES),
      language: z.enum(offeredLanguages(true)),
    }),
  )
  .handler(({ data: { nickname, page, language } }) => loadPublicProfile(nickname, page, language));

export const ownProfileQuery = (language: Language) =>
  queryOptions({
    queryKey: ["profile", language],
    queryFn: ({ signal }) =>
      loadInTime(
        (limited) =>
          askPlatform(`/profile?locale=${language}`, { schema: ownProfileSchema, signal: limited }),
        signal,
      ),
    retry: false,
  });

/** For the loader of the page. In the browser, the editor asks itself. */
export const loadOwnProfile = createIsomorphicFn()
  .server((language: Language) => readOwnProfileOnServer(language))
  .client((_language: Language): Promise<OwnProfile | undefined> => Promise.resolve(undefined));

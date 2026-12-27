import { type Progression, progressionSchema } from "@knit-arcade/contracts";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { createIsomorphicFn } from "@tanstack/react-start";

import { loadInTime } from "../app-shell/section.tsx";
import { askPlatform } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import { readProgressionOnServer } from "./read-progression.server.ts";

const PROGRESSION = "progression";

export const progressionQuery = (language: Language) =>
  queryOptions({
    queryKey: [PROGRESSION, language],
    queryFn: ({ signal }) =>
      loadInTime(
        (limited) =>
          askPlatform(`/progression?locale=${language}`, {
            schema: progressionSchema,
            signal: limited,
          }),
        signal,
      ),
    retry: false,
  });

/** For the loader of the page. In the browser, the page asks itself. */
export const loadProgression = createIsomorphicFn()
  .server((language: Language) => readProgressionOnServer(language))
  .client((_language: Language): Promise<Progression | undefined> => Promise.resolve(undefined));

/** Reads the progress again after something that gave XP. */
export async function refreshProgression(client: QueryClient): Promise<void> {
  await client.invalidateQueries({ queryKey: [PROGRESSION] });
}

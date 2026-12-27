import { type QuestReplacement, type Quests, questsSchema } from "@knit-arcade/contracts";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { createIsomorphicFn } from "@tanstack/react-start";

import { loadInTime } from "../app-shell/section.tsx";
import { askPlatform } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import { readQuestsOnServer } from "./read-quests.server.ts";

const QUESTS = "quests";

/** The quests of today. */
export const questsQuery = (language: Language) =>
  queryOptions({
    queryKey: [QUESTS, language],
    queryFn: ({ signal }) => loadInTime((limited) => askForQuests(language, limited), signal),
    retry: false,
  });

export const askForQuests = (language: Language, signal: AbortSignal): Promise<Quests> =>
  askPlatform(`/quests?locale=${language}`, { schema: questsSchema, signal });

/** The quests that a session completed. They come a moment after its settlement. */
export const questNewsQuery = (gameSessionId: string, language: Language) =>
  queryOptions({
    queryKey: ["quest-news", gameSessionId, language],
    queryFn: async ({ signal }) => {
      const path = `/quests?gameSessionId=${gameSessionId}&locale=${language}` as const;
      return (await askPlatform(path, { schema: questsSchema, signal })).quests;
    },
    retry: false,
  });

/** For the loader of the page. In the browser, the page asks itself. */
export const loadQuests = createIsomorphicFn()
  .server((language: Language) => readQuestsOnServer(language))
  .client((_language: Language): Promise<Quests | undefined> => Promise.resolve(undefined));

/** Shows at once that a quest was replaced. */
export function showReplaced(
  client: QueryClient,
  language: Language,
  { replacedQuestId, quest }: QuestReplacement,
): void {
  client.setQueryData(
    questsQuery(language).queryKey,
    (known) =>
      known && {
        ...known,
        replacementAvailable: false,
        quests: known.quests.map((each) => (each.id === replacedQuestId ? quest : each)),
      },
  );
}

export async function refreshQuests(client: QueryClient): Promise<void> {
  await client.invalidateQueries({ queryKey: [QUESTS] });
}

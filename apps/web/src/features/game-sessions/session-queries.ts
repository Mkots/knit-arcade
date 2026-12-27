import {
  endedGameSessionsSchema,
  type GameSession,
  gameSessionSchema,
} from "@knit-arcade/contracts";
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";

import { loadInTime } from "../app-shell/section.tsx";
import { askPlatform } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";

const SESSIONS = "game-sessions";
const FIRST_PAGE = "";

export const gameSessionQuery = (id: string) =>
  queryOptions({
    queryKey: [SESSIONS, id],
    queryFn: ({ signal }) =>
      askPlatform(`/game-sessions/${id}`, { schema: gameSessionSchema, signal }),
    retry: false,
  });

/** One session for its own page, with the title of its game in the language of the page. */
export const sessionPageQuery = ({
  id,
  language,
}: {
  readonly id: string;
  readonly language: Language;
}) =>
  queryOptions({
    queryKey: [SESSIONS, id, language],
    queryFn: ({ signal }) =>
      loadInTime(
        (limited) =>
          askPlatform(`/game-sessions/${encodeURIComponent(id)}?locale=${language}`, {
            schema: gameSessionSchema,
            signal: limited,
          }),
        signal,
      ),
    retry: false,
  });

/** The sessions that are over, newest first and page by page. */
export const endedSessionsQuery = (language: Language) =>
  infiniteQueryOptions({
    queryKey: [SESSIONS, "ended", language],
    queryFn: ({ pageParam, signal }) => {
      const query = new URLSearchParams({
        state: "ended",
        locale: language,
        ...(pageParam !== FIRST_PAGE && { cursor: pageParam }),
      });
      return loadInTime(
        (limited) =>
          askPlatform(`/game-sessions?${query.toString()}`, {
            schema: endedGameSessionsSchema,
            signal: limited,
          }),
        signal,
      );
    },
    initialPageParam: FIRST_PAGE,
    getNextPageParam: ({ nextCursor }) => nextCursor,
    retry: false,
  });

export function isFinal(session: GameSession | undefined): boolean {
  return session?.state === "settled" || session?.state === "refunded";
}

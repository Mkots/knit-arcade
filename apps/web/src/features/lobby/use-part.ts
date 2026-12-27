import { useQuery, type UseQueryResult } from "@tanstack/react-query";

import { loadInTime } from "../app-shell/section.tsx";
import { PlatformError } from "../gateway/ask-platform.ts";
import type { Part } from "../public-content/load-lobby.server.ts";

export type PartQuery<Value> = Pick<
  UseQueryResult<Value>,
  "data" | "error" | "isFetching" | "refetch"
>;

interface PartOptions<Value> {
  /** Different for each load of the page, so that an older answer never stands in. */
  readonly key: readonly [string, number];
  readonly part: Part<Value>;
  readonly load: (signal: AbortSignal) => Promise<Value>;
}

/** A part that came with the page. The browser only asks for it if it failed and the visitor wants to try again. */
export function usePart<Value>({ key, part, load }: PartOptions<Value>): PartQuery<Value> {
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["lobby", ...key],
    queryFn: ({ signal }) => loadInTime(load, signal),
    enabled: false,
    retry: false,
  });
  if (part.status !== "unavailable") return { data: part.value, error: null, isFetching, refetch };
  return {
    data,
    error: data === undefined ? (error ?? new PlatformError("unavailable")) : null,
    isFetching,
    refetch,
  };
}

import type { UseQueryResult } from "@tanstack/react-query";
import { useEffect } from "react";

/** The browser counts no longer time than this. */
const MAX_DELAY_MS = 2 ** 31 - 1;

/**
 * Loads an answer again at the earliest of the given instants. The time until then is measured from `now` of the answer, because the clock of
 * the device may be wrong.
 */
export function useReloadAt<T extends { readonly now: string }>(
  { data, dataUpdatedAt, refetch }: Pick<UseQueryResult<T>, "data" | "dataUpdatedAt" | "refetch">,
  readInstants: (answer: T) => readonly (string | undefined)[],
): void {
  const now = data && Date.parse(data.now);
  const instants = data === undefined ? [] : readInstants(data);
  const next = Math.min(
    ...instants.flatMap((instant) => (instant === undefined ? [] : [Date.parse(instant)])),
  );
  useEffect(() => {
    if (now === undefined || next === Infinity) return;
    const delay = Math.max(0, next - now - (Date.now() - dataUpdatedAt));
    if (delay > MAX_DELAY_MS) return;
    const timer = setTimeout(() => void refetch(), delay);
    return () => clearTimeout(timer);
  }, [now, next, dataUpdatedAt, refetch]);
}

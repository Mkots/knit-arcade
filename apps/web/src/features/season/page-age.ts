import type { SeasonAnswer } from "@knit-arcade/contracts";

import { MAX_SHARED_SECONDS } from "../caching/cache-policy.ts";

/** How long the page waits for the season. The answer can already be this old when the page is stored. */
export const SEASON_TIMEOUT_MS = 5000;

/** How long others may keep the page, in seconds, so that no copy outlives its season. */
export function shareableSeconds({ now, season }: Pick<SeasonAnswer, "now" | "season">): number {
  const left = Date.parse(season.endsAt) - Date.parse(now) - SEASON_TIMEOUT_MS;
  return Math.min(Math.max(Math.floor(left / 1000), 0), MAX_SHARED_SECONDS);
}

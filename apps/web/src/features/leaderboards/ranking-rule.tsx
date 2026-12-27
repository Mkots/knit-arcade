import type { ReactElement } from "react";

import { rankingsTexts } from "../../texts/leaderboards.ts";
import { Instant } from "../language/instant.tsx";
import { useTexts } from "../language/texts.ts";

/** What counts in a ranking, and until when. */
// [impl:leaderboards/fr-015#1]
export function RankingRule({
  rule,
  endsAt,
}: {
  readonly rule: string;
  /** Of a season that still runs. */
  readonly endsAt?: string;
}): ReactElement {
  const texts = useTexts(rankingsTexts);
  return (
    <div className="flex max-w-[70ch] flex-col gap-1">
      <p>{rule}</p>
      {endsAt !== undefined && (
        <p>
          {texts.runsUntil} <Instant value={endsAt} isEnd />
        </p>
      )}
    </div>
  );
}

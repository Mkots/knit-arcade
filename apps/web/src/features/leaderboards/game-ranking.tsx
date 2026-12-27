import type { GameRanking } from "@knit-arcade/contracts";
import { SectionState } from "@knit-arcade/ui";
import type { ReactElement, ReactNode } from "react";

import { rankingsTexts, rankingTexts } from "../../texts/leaderboards.ts";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { RankingRule } from "./ranking-rule.tsx";
import { RankingTable } from "./ranking-table.tsx";

/** What counts, the best scores, and the own one if it is not among them. */
export function GamePlaces({
  ranking: { season, entries, own },
  step,
}: {
  readonly ranking: GameRanking;
  /** The way to a first score, where it is not on the page already. */
  readonly step?: ReactNode;
}): ReactElement {
  const texts = useTexts(rankingTexts);
  const { gameRule } = useTexts(rankingsTexts);
  const { number } = formatsFor(useLanguage());
  return (
    <div className="flex flex-col gap-4">
      <RankingRule rule={gameRule} endsAt={season.endsAt} />
      {entries.length === 0 ? (
        <SectionState mood="sleeping" text={texts.noScores}>
          {step}
        </SectionState>
      ) : (
        <RankingTable caption={texts.firstPlaces} kind="game" entries={entries} />
      )}
      {entries.length > 0 && own !== null && !entries.some(({ isOwn }) => isOwn) && (
        <p>
          {own.place === null || own.score === null
            ? texts.noOwnScore
            : texts.ownScore(number(own.place), number(own.score))}
        </p>
      )}
    </div>
  );
}

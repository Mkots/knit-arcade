import type { RankedPlayer } from "@knit-arcade/contracts";
import type { ReactElement } from "react";

import { rankingTexts } from "../../texts/leaderboards.ts";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { PlayerBadge } from "../player-profile/player-badge.tsx";

const CELL = "border-seam border-b border-dashed py-2 pr-3 text-left align-middle";
/** On a phone, the level is below the name. */
const LEVEL_CELL = `${CELL} hidden sm:table-cell`;

/** An entry of a season has XP, and one of a game a score. Both are null for a former player. */
interface Entry {
  readonly place: number;
  readonly player: RankedPlayer | null;
  readonly isOwn: boolean;
  readonly level?: number | null;
  readonly xp?: number | null;
  readonly score?: number;
}

interface RankingTableProps {
  readonly caption: string;
  readonly kind: "season" | "game";
  readonly entries: readonly Entry[];
}

/** Places with their players, for eyes and for screen readers. The own row says so with a word. */
// [impl:leaderboards/fr-016#1]
export function RankingTable({ caption, kind, entries }: RankingTableProps): ReactElement {
  const texts = useTexts(rankingTexts);
  const isSeason = kind === "season";
  return (
    <table className="w-full max-w-2xl">
      <caption className="pb-2 text-left font-bold">{caption}</caption>
      <thead>
        <tr>
          <th scope="col" className={CELL}>
            {texts.place}
          </th>
          <th scope="col" className={CELL}>
            {texts.player}
          </th>
          {isSeason && (
            <th scope="col" className={LEVEL_CELL}>
              {texts.level}
            </th>
          )}
          <th scope="col" className={CELL}>
            {isSeason ? texts.xp : texts.score}
          </th>
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => (
          <Row key={entry.place} entry={entry} isSeason={isSeason} />
        ))}
      </tbody>
    </table>
  );
}

function Row({
  entry: { place, player, isOwn, level, xp, score },
  isSeason,
}: {
  readonly entry: Entry;
  readonly isSeason: boolean;
}): ReactElement {
  const texts = useTexts(rankingTexts);
  const { number } = formatsFor(useLanguage());
  const result = xp ?? score;
  return (
    <tr className={isOwn ? "bg-season-soft" : ""}>
      <td className={`${CELL} pl-1 tabular-nums`}>{number(place)}</td>
      <th scope="row" className={`${CELL} font-normal wrap-anywhere`}>
        {player === null ? texts.formerPlayer : <PlayerBadge {...player} />}
        {isOwn && <strong className="block">{texts.you}</strong>}
        {typeof level === "number" && (
          <span className="text-bark block text-sm sm:hidden">{texts.levelOf(number(level))}</span>
        )}
      </th>
      {isSeason && (
        <td className={`${LEVEL_CELL} tabular-nums`}>
          {typeof level === "number" && number(level)}
        </td>
      )}
      <td className={`${CELL} tabular-nums`}>{typeof result === "number" && number(result)}</td>
    </tr>
  );
}

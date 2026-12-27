import type { Tournament, TournamentStanding } from "@knit-arcade/contracts";
import { type ReactElement, useId } from "react";

import { standingsTexts } from "../../texts/tournaments.ts";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { PlayerBadge } from "../player-profile/player-badge.tsx";
import { describeAmount } from "../wallet/amounts.ts";

const CELL = "border-seam border-b border-dashed py-2 pr-3 text-left align-middle";

/** Who is ahead, or who won. */
export function Standings({
  standings: { provisional, places },
}: {
  readonly standings: NonNullable<Tournament["standings"]>;
}): ReactElement {
  const texts = useTexts(standingsTexts);
  const titleId = useId();
  const columns = [texts.place, texts.player, texts.score, ...(provisional ? [] : [texts.prize])];
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-4">
      <h2 id={titleId} className="text-xl font-bold">
        {provisional ? texts.provisional : texts.final}
      </h2>
      {provisional && <p className="text-bark text-sm">{texts.hint}</p>}
      {places.length === 0 ? (
        <p>{provisional ? texts.empty : texts.noPlaces}</p>
      ) : (
        <table aria-labelledby={titleId} className="w-full max-w-2xl">
          <thead>
            <tr>
              {columns.map((name) => (
                <th key={name} scope="col" className={CELL}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {places.map((standing) => (
              <Row key={standing.place} standing={standing} isFinal={!provisional} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Row({
  standing: { place, player, score, attempts, prizeBeads, isOwn },
  isFinal,
}: {
  readonly standing: TournamentStanding;
  readonly isFinal: boolean;
}): ReactElement {
  const texts = useTexts(standingsTexts);
  const language = useLanguage();
  const { number, plural } = formatsFor(language);
  return (
    <tr className={isOwn ? "bg-season-soft" : ""}>
      <td className={`${CELL} pl-1 tabular-nums`}>{number(place)}</td>
      <th scope="row" className={`${CELL} font-normal wrap-anywhere`}>
        {player === null ? texts.formerPlayer : <PlayerBadge {...player} />}
        {isOwn && <strong className="block">{texts.you}</strong>}
      </th>
      <td className={`${CELL} tabular-nums`}>
        {number(score)}
        <span className="text-bark block text-sm">
          {plural(attempts, { one: texts.attempt, other: texts.attempts })}
        </span>
      </td>
      {isFinal && (
        <td className={`${CELL} tabular-nums`}>
          {describeAmount(prizeBeads ?? 0, "beads", language)}
        </td>
      )}
    </tr>
  );
}

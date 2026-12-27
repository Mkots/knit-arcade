import type { ReactElement } from "react";

import { tournamentRuleTexts } from "../../texts/tournaments.ts";
import { useTexts } from "../language/texts.ts";

/** What a player has to know before paying. */
export function Rules(): ReactElement {
  const { title, stake, score, sum, refund } = useTexts(tournamentRuleTexts);
  return (
    <ul aria-label={title} className="list-disc pl-6">
      {[stake, score, sum, refund].map((rule) => (
        <li key={rule}>{rule}</li>
      ))}
    </ul>
  );
}

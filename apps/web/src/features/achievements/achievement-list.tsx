import type { AchievementList } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import { type ReactElement, useId, useState } from "react";

import { achievementTexts } from "../../texts/achievements.ts";
import { LoadedSection } from "../app-shell/section.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { AchievementCards } from "./achievement-card.tsx";
import { achievementsQuery } from "./achievement-queries.ts";

const LINES = 24;

interface AchievementsSectionProps {
  /** What the server read for the first view of the page. */
  readonly initial: AchievementList | undefined;
  /** The titles of all games on offer by their identifiers. */
  readonly games: Readonly<Record<string, string>>;
  readonly isGuest: boolean;
}

/** All goals of the arcade. A guest sees them without any progress. */
export function AchievementsSection({
  initial,
  games,
  isGuest,
}: AchievementsSectionProps): ReactElement {
  const texts = useTexts(achievementTexts);
  const query = useQuery({
    ...achievementsQuery(useLanguage()),
    ...(initial !== undefined && { initialData: initial, refetchOnMount: false }),
  });
  const [chosen, setChosen] = useState("");
  const limited = new Set(query.data?.achievements.map(({ gameId }) => gameId));
  const offered = Object.entries(games).filter(([id]) => limited.has(id));
  // A game can leave the list while it is chosen.
  const gameId = offered.some(([id]) => id === chosen) ? chosen : "";
  return (
    <LoadedSection
      title={texts.title}
      query={query}
      lines={LINES}
      isEmpty={({ achievements }) => achievements.length === 0}
      empty={{ text: texts.empty }}
      controls={
        <>
          {isGuest && <p className="max-w-[70ch]">{texts.guest}</p>}
          {offered.length > 0 && <GameChoice games={offered} value={gameId} onChange={setChosen} />}
        </>
      }
    >
      {({ achievements }) => (
        <AchievementCards
          achievements={achievements.filter((each) => gameId === "" || each.gameId === gameId)}
          games={games}
        />
      )}
    </LoadedSection>
  );
}

interface GameChoiceProps {
  readonly games: readonly (readonly [id: string, title: string])[];
  /** Empty for all games. */
  readonly value: string;
  readonly onChange: (gameId: string) => void;
}

function GameChoice({ games, value, onChange }: GameChoiceProps): ReactElement {
  const texts = useTexts(achievementTexts);
  const id = useId();
  return (
    <p className="flex flex-wrap items-center gap-3">
      <label htmlFor={id} className="font-bold">
        {texts.game}
      </label>
      <select
        id={id}
        value={value}
        onChange={({ target }) => onChange(target.value)}
        className="border-seam bg-linen text-ink rounded-mark min-h-11 max-w-full border px-3"
      >
        <option value="">{texts.allGames}</option>
        {games.map(([gameId, title]) => (
          <option key={gameId} value={gameId}>
            {title}
          </option>
        ))}
      </select>
    </p>
  );
}

import type { Achievement } from "@knit-arcade/contracts";
import type { ReactElement } from "react";

import {
  achievementProgressTexts,
  achievementTexts,
  metricTexts,
} from "../../texts/achievements.ts";
import { ProgressBar } from "../app-shell/progress-bar.tsx";
import { formatsFor } from "../language/formats.ts";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeTierReward } from "./tier-reward.ts";

interface AchievementCardsProps {
  readonly achievements: readonly Achievement[];
  /** The titles of games by their identifiers. The page of a game needs none. */
  readonly games?: Readonly<Record<string, string>>;
}

export function AchievementCards({ achievements, games }: AchievementCardsProps): ReactElement {
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {achievements.map((achievement) => (
        // One that belongs to a season appears once for each season.
        <li
          key={`${achievement.id} ${seasonOf(achievement)}`}
          className="rounded-patch bg-linen shadow-patch flex flex-col gap-3 p-4"
        >
          <AchievementCard
            achievement={achievement}
            game={achievement.gameId === null ? undefined : games?.[achievement.gameId]}
          />
        </li>
      ))}
    </ul>
  );
}

const seasonOf = ({ period }: Achievement): string =>
  period.kind === "season" ? period.seasonId : "";

/** A goal with its three tiers, what they pay, and how far the player is. */
function AchievementCard({
  achievement,
  game,
}: {
  readonly achievement: Achievement;
  readonly game: string | undefined;
}): ReactElement {
  const texts = useTexts(achievementTexts);
  const { number } = formatsFor(useLanguage());
  const { title, description, picture, minimumPerformance, state, value } = achievement;
  return (
    <>
      <div className="flex items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 className="text-lg font-bold wrap-anywhere">{title}</h3>
          <p>{description}</p>
          {game !== undefined && <p className="text-bark text-sm">{texts.onlyGame(game)}</p>}
          {minimumPerformance !== null && (
            <p className="text-bark text-sm">{texts.minimum(number(minimumPerformance))}</p>
          )}
        </div>
        {picture !== null && (
          <img
            src={picture.url}
            width={picture.width}
            height={picture.height}
            alt={picture.alt ?? ""}
            loading="lazy"
            className="rounded-mark size-16 shrink-0 object-contain"
          />
        )}
      </div>
      <Tiers achievement={achievement} />
      {state === "open" && value !== null && <WayToNext achievement={achievement} value={value} />}
      <Period achievement={achievement} />
    </>
  );
}

/** An ended achievement has nothing to earn any more, so only what was unlocked is left of it. */
function Tiers({
  achievement: { state, tiers },
}: {
  readonly achievement: Achievement;
}): ReactElement {
  const texts = useTexts(achievementTexts);
  const language = useLanguage();
  const { number } = formatsFor(language);
  const shown = tiers.filter(({ unlockedAt }) => state === "open" || unlockedAt !== null);
  if (shown.length === 0) return <p>{texts.noTier}</p>;
  return (
    <ul className="flex flex-col gap-1">
      {shown.map(({ tier, threshold, reward, unlockedAt }) => (
        <li key={tier}>
          <p>
            <span className="font-bold">{`${texts[tier]} ${number(threshold)}`}</span>
            {unlockedAt !== null && (
              <>
                {`, ${texts.unlocked} `}
                <Instant value={unlockedAt} />
              </>
            )}
          </p>
          <p className="text-bark text-sm">{describeTierReward(reward, language)}</p>
        </li>
      ))}
    </ul>
  );
}

function WayToNext({
  achievement: { tiers, metric },
  value,
}: {
  readonly achievement: Achievement;
  readonly value: number;
}): ReactElement {
  const texts = useTexts(achievementTexts);
  const progress = useTexts(achievementProgressTexts);
  const units = useTexts(metricTexts);
  const { number } = formatsFor(useLanguage());
  const next = tiers.find(({ unlockedAt }) => unlockedAt === null);
  if (next === undefined) return <p className="font-bold">{texts.complete}</p>;
  const { tier, threshold } = next;
  const way = progress.of(number(value), number(threshold), units[metric]);
  return (
    <div className="flex flex-col gap-1">
      <ProgressBar label={texts.wayTo(texts[tier])} text={way} value={value} max={threshold} />
      <p className="font-bold">{way}</p>
    </div>
  );
}

function Period({
  achievement: { state, period, countsFrom },
}: {
  readonly achievement: Achievement;
}): ReactElement {
  const texts = useTexts(achievementTexts);
  const { season } = formatsFor(useLanguage());
  return (
    <div className="text-bark text-sm">
      {state === "ended" && <p className="text-ink font-bold">{texts.ended}</p>}
      {period.kind === "season" && <p>{texts.season(season(period.seasonId))}</p>}
      {period.kind === "window" && (
        <p>
          {texts.starts} <Instant value={period.startsAt} isEnd />
        </p>
      )}
      {period.kind !== "permanent" && (
        <p>
          {period.kind === "season" ? texts.seasonEnds : texts.ends}{" "}
          <Instant value={period.endsAt} isEnd />
        </p>
      )}
      {state === "open" && period.kind !== "window" && (
        <p>
          {texts.countsFrom} <Instant value={countsFrom} />
        </p>
      )}
    </div>
  );
}

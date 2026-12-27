import type { AchievementList, AchievementTier } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { achievementTexts } from "../../texts/achievements.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeTierReward } from "./tier-reward.ts";

interface NewTier {
  readonly key: string;
  readonly achievement: string;
  readonly tier: AchievementTier;
  readonly reward: AchievementList["achievements"][number]["tiers"][number]["reward"];
}

/** The tiers of a session, which all have the instant of its charge. Other tiers of the same achievements are older. */
export function findNewTiers(
  { achievements }: AchievementList,
  chargedAt: string,
): readonly NewTier[] {
  return achievements.flatMap(({ id, title, period, tiers }) =>
    tiers
      .filter(({ unlockedAt }) => unlockedAt === chargedAt)
      .map(({ tier, reward }) => ({
        key: `${id} ${period.kind === "season" ? period.seasonId : period.kind} ${tier}`,
        achievement: title,
        tier,
        reward,
      })),
  );
}

/**
 * Names the tiers that a session unlocked. The region is there from the beginning, so assistive technology says each entry once, at the moment
 * when it is added.
 */
// [impl:achievements/fr-016#1]
export function AchievementNews({ tiers }: { readonly tiers: readonly NewTier[] }): ReactElement {
  const texts = useTexts(achievementTexts);
  const language = useLanguage();
  return (
    <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
      {tiers.map(({ key, tier, achievement, reward }) => (
        <div key={key} className="stitched rounded-patch bg-linen p-4">
          <p className="font-bold">{texts.news(texts[tier], achievement)}</p>
          <p>{describeTierReward(reward, language)}</p>
        </div>
      ))}
      {tiers.length > 0 && (
        <p>
          <Link to="/rewards" className="inline-flex min-h-11 items-center underline">
            {texts.toList}
          </Link>
        </p>
      )}
    </div>
  );
}

import type { Achievement } from "@knit-arcade/contracts";

import { achievementTexts } from "../../texts/achievements.ts";
import { formatsFor } from "../language/formats.ts";
import type { Language } from "../language/languages.ts";
import { textsIn } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";

/** Everything that a tier pays, in words. */
export function describeTierReward(
  { stitches, loyaltyBoosters, xp }: Achievement["tiers"][number]["reward"],
  language: Language,
): string {
  const texts = textsIn(achievementTexts, language);
  return [
    describeAmount(stitches, "stitches", language),
    ...(loyaltyBoosters > 0 ? [texts.loyalty] : []),
    texts.xp(formatsFor(language).number(xp)),
  ].join(", ");
}

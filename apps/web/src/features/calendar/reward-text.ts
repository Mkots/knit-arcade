import type { CalendarDay } from "@knit-arcade/contracts";

import { calendarTexts } from "../../texts/rewards.ts";
import type { Language } from "../language/languages.ts";
import { textsIn } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";

/** Each part of a reward in words. */
export function describeReward(
  { stitches, booster }: CalendarDay["reward"],
  language: Language,
): { readonly stitches: string; readonly booster: string | undefined } {
  const texts = textsIn(calendarTexts, language);
  return {
    stitches: describeAmount(stitches, "stitches", language),
    booster: booster === null ? undefined : texts[booster],
  };
}

import type { Quest } from "@knit-arcade/contracts";

import { formatsFor } from "../language/formats.ts";
import type { Language } from "../language/languages.ts";
import { describeAmount } from "../wallet/amounts.ts";

/** The condition of a quest, with its number and its game in their places. */
export function describeQuest(
  { text, target, game }: Pick<Quest, "text" | "target" | "game">,
  language: Language,
): string {
  const values: Readonly<Record<string, string | undefined>> = {
    "{target}": formatsFor(language).number(target),
    "{game}": game?.title,
  };
  // One pass, so that a title with a brace in it stays what it is.
  return text.replaceAll(/\{\w+\}/g, (placeholder) => values[placeholder] ?? placeholder);
}

/** Both parts of the reward in the format of the language. */
export const describeQuestReward = (
  { stitches, xp }: Quest["reward"],
  language: Language,
): readonly [stitches: string, xp: string] => [
  describeAmount(stitches, "stitches", language),
  formatsFor(language).number(xp),
];

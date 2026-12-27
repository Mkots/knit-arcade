import { progressTexts } from "../../texts/progression.ts";
import type { Language } from "../language/languages.ts";
import { textsIn } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";

interface LevelReward {
  readonly beads: number;
  readonly booster: boolean;
  readonly item: { readonly name: string; readonly compensated: boolean } | null;
}

/** Every part of the reward of a level in words. */
export function describeLevelReward(
  { beads, booster, item }: LevelReward,
  language: Language,
): readonly string[] {
  const texts = textsIn(progressTexts, language);
  return [
    describeAmount(beads, "beads", language),
    ...(booster ? [texts.booster] : []),
    ...(item === null ? [] : [item.compensated ? texts.compensated(item.name) : item.name]),
  ];
}

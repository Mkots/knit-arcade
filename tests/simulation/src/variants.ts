import type { Tricks } from "./day.ts";
import { measure, type Measured, measureGain } from "./measures.ts";
import type { Profile } from "./profiles.ts";
import { PLATFORM_RULES, type Rules } from "./rules.ts";
import { simulate } from "./season.ts";

const STITCHES = 100;

/**
 * How each number of the economy is changed. Where it can, a change gives the rule another input, so that the rule itself still rounds. None
 * of them repeats a rule.
 */
const CHANGES = {
  payout: ({ payout }, factor) => ({
    payout: (stake, performance) => payout(stake * factor, performance),
  }),
  "price of a continue": ({ spend }, factor) => ({
    spend: (stake, continues) => stake + Math.round((spend(stake, continues) - stake) * factor),
  }),
  "stitches for spend": ({ stitchesOfSpend }, factor) => ({
    stitchesOfSpend: (spent, factors) => stitchesOfSpend(spent * factor, factors),
  }),
  "XP for spend": ({ xpOfSpend }, factor) => ({
    xpOfSpend: (spent, booster) => xpOfSpend(spent * factor, booster),
  }),
  "XP needed for a level": ({ levelForXp, xpForLevel }, factor) => ({
    levelForXp: (xp) => levelForXp(xp / factor),
    xpForLevel: (level) => xpForLevel(level) * factor,
  }),
  "beads of a level": ({ bundleOfLevel }, factor) => ({
    bundleOfLevel: (itemId) => {
      const bundle = bundleOfLevel(itemId);
      return { ...bundle, beads: Math.round(bundle.beads * factor) };
    },
  }),
  "stitches of quests": ({ stitchesOfQuest }, factor) => ({
    stitchesOfQuest: (difficulty) => Math.round(stitchesOfQuest(difficulty) * factor),
  }),
  // The price of a missed day follows its stitches.
  "stitches of the calendar": ({ rewardOfDay, priceOfDay }, factor) => ({
    rewardOfDay: (day) => {
      const reward = rewardOfDay(day);
      return { ...reward, stitches: Math.round(reward.stitches * factor) };
    },
    priceOfDay: (day) => Math.round(priceOfDay(day) * factor),
  }),
  "stitches of achievements": ({ bundleOfTier }, factor) => ({
    bundleOfTier: (tier) => {
      const bundle = bundleOfTier(tier);
      return { ...bundle, stitches: Math.round(bundle.stitches * factor) };
    },
  }),
  "rate of the exchange": ({ beadsFor }, factor) => ({
    beadsFor: (stitches) => Math.round(beadsFor(stitches) * factor),
  }),
  "mean performance": ({ skill }, factor) => ({ skill: skill * factor }),
} satisfies Record<string, (rules: Rules, factor: number) => Partial<Rules>>;

type ChangeName = keyof typeof CHANGES;

export interface Change {
  readonly number: ChangeName;
  readonly factor: number;
}

export const describeChange = ({ number, factor }: Change): string =>
  `${number} ${Math.round(Math.abs(factor - 1) * 100)} percent ${factor > 1 ? "higher" : "lower"}`;

export const changeRules = (rules: Rules, { number, factor }: Change): Rules => ({
  ...rules,
  ...CHANGES[number](rules, factor),
});

/** Every number alone, once higher and once lower. */
// [impl:platform-quality/fr-020#1]
export const ALL_CHANGES: readonly Change[] = Object.keys(CHANGES).flatMap((number) =>
  isChangeName(number)
    ? [
        { number, factor: 1.2 },
        { number, factor: 0.8 },
      ]
    : [],
);

function isChangeName(name: string): name is ChangeName {
  return name in CHANGES;
}

/** What an optimizer could do on purpose, and the same life without it. */
export const EXPLOITATIONS: readonly {
  readonly name: string;
  readonly without: Tricks;
  readonly tricks: Tricks;
}[] = [
  { name: "provoking failures", without: {}, tricks: { provokesFailures: true } },
  { name: "emptying the balance for the refill", without: {}, tricks: { emptiesBalance: true } },
  {
    name: "buying back days without a booster",
    without: { missesDays: true },
    tricks: { missesDays: true, buysBackPlainDays: true },
  },
];

/** One simulation, described with plain data, so that another thread can do it. */
export interface Job {
  readonly seed: number;
  readonly players: number;
  readonly seasons: number;
  /** The number of the first season that is judged, from 0 on. */
  readonly judgedFrom: number;
  readonly change?: Change;
  readonly tricks?: Tricks;
  readonly only?: Profile;
}

export interface Outcome {
  readonly measured: readonly Measured[];
  /** Beads and exchangeable stitches that a player gained on average in a judged season. */
  readonly gain: number;
  /** All beads that players got and paid, by their cause. */
  readonly beads: ReadonlyMap<string, number>;
}

export function runJob({ change, judgedFrom, ...plan }: Job, platform = PLATFORM_RULES): Outcome {
  const rules = change === undefined ? platform : changeRules(platform, change);
  const seasons = simulate({ ...plan, rules });
  return {
    measured: measure(seasons, judgedFrom),
    gain: measureGain(seasons, judgedFrom, rules.beadsFor(STITCHES) / STITCHES),
    beads: seasons.at(-1)?.beads ?? new Map(),
  };
}

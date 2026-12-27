import type { XpSource } from "@knit-arcade/contracts";

import { PLAIN_PERMILLE } from "../daily-rewards/index.ts";

/** Every fixed amount of XP. A feature that awards one of them takes it from here. */
// [impl:progression/fr-004#1]
// [impl:progression/fr-003#1]
export const XP_AMOUNTS = {
  activeDay: 50,
  quest: 50,
  achievementTier: { bronze: 100, silver: 250, gold: 500 },
  tournamentParticipation: 100,
  /** For the first, the second and the third place. */
  tournamentPlaces: [1000, 600, 400],
} as const;

const FIXED_AMOUNTS: Readonly<Record<Exclude<XpSource, "session">, readonly number[]>> = {
  active_day: [XP_AMOUNTS.activeDay],
  quest: [XP_AMOUNTS.quest],
  achievement_tier: Object.values(XP_AMOUNTS.achievementTier),
  tournament_participation: [XP_AMOUNTS.tournamentParticipation],
  tournament_place: XP_AMOUNTS.tournamentPlaces,
};

/** What an amount is worth with a booster, rounded down. */
export const boostXp = (baseXp: number, boosterPermille: number): number =>
  Math.floor((baseXp * boosterPermille) / PLAIN_PERMILLE);

/** Only a session is worth as much as was spent on it. */
export function isPossibleAmount(source: XpSource, amount: number): boolean {
  if (source === "session") return Number.isSafeInteger(amount) && amount >= 1;
  return FIXED_AMOUNTS[source].includes(amount);
}

import type { BoosterKind, DayState, ReceivedDay } from "@knit-arcade/contracts";

const HOUR_MS = 60 * 60 * 1000;
const BOOSTER_MS = 24 * HOUR_MS;
const BOOSTER_PRICE = 200;

/** The strength of every booster. */
export const BOOSTER_PERMILLE = 1500;
/** What an amount is worth without a booster. */
export const PLAIN_PERMILLE = 1000;

const BOOSTER_DAYS: Readonly<Record<number, BoosterKind>> = {
  7: "xp",
  14: "loyalty",
  21: "xp",
  28: "loyalty",
};

interface DayReward {
  readonly stitches: number;
  readonly booster: BoosterKind | null;
}

/** The reward of a day by its number in the month. It is the same in every month and for every player. */
// [impl:daily-rewards/fr-002#1]
export function rewardOfDay(day: number): DayReward {
  return { stitches: 40 + 4 * day, booster: BOOSTER_DAYS[day] ?? null };
}

/** What a missed day costs in stitches. */
// [impl:daily-rewards/fr-007#1]
export function priceOfDay(day: number): number {
  const { stitches, booster } = rewardOfDay(day);
  return 2 * stitches + (booster === null ? 0 : BOOSTER_PRICE);
}

export interface Interval {
  readonly startsAt: Date;
  /** Excluded. */
  readonly endsAt: Date;
}

/** The interval of a new booster: from now on, or after the last one of its kind. */
// [impl:daily-rewards/fr-014#1]
export function nextBooster(lastEnd: Date | undefined, now: Date): Interval {
  const start = Math.max(now.getTime(), lastEnd?.getTime() ?? 0);
  return { startsAt: new Date(start), endsAt: new Date(start + BOOSTER_MS) };
}

/** A day in UTC as `YYYY-MM-DD`. Such days can be compared as texts. */
export const dayOf = (instant: Date): string => instant.toISOString().slice(0, 10);

const CALENDAR_KEY = "calendar:";

/** The key of the bundle of a day, the same for a claim and for buying back. */
export const keyOfDay = (day: string): string => `${CALENDAR_KEY}${day}`;
export const dayOfKey = (sourceKey: string): string => sourceKey.slice(CALENDAR_KEY.length);

export const numberOfDay = (day: string): number => Number(day.slice(8));

interface Month {
  /** `YYYY-MM`. */
  readonly id: string;
  readonly endsAt: Date;
  /** Every day that exists in it. */
  readonly days: readonly string[];
}

/** The calendar month in UTC that contains an instant. */
export function monthOf(instant: Date): Month {
  const id = instant.toISOString().slice(0, 7);
  const endsAt = new Date(Date.UTC(instant.getUTCFullYear(), instant.getUTCMonth() + 1));
  const days = Array.from(
    { length: daysInMonth(id) },
    (_, index) => `${id}-${String(index + 1).padStart(2, "0")}`,
  );
  return { id, endsAt, days };
}

/** How many days a month such as `2027-02` has. */
export function daysInMonth(month: string): number {
  const end = new Date(`${month}-01T00:00:00.000Z`);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return new Date(end.getTime() - HOUR_MS).getUTCDate();
}

interface DayOfPlayer {
  readonly day: string;
  readonly today: string;
  readonly registrationDay: string;
  /** How the player received the reward, if they did. */
  readonly way: ReceivedDay["way"] | undefined;
}

/** The first rule that matches decides. */
export function stateOfDay({ day, today, registrationDay, way }: DayOfPlayer): DayState {
  if (way !== undefined) return way;
  if (day < registrationDay) return "before_registration";
  if (day === today) return "available";
  return day < today ? "missed" : "upcoming";
}

export type RewardSource = "calendar" | "quest" | "achievement" | "level";

/** Rewards that are granted together. */
export interface Bundle {
  readonly beads: number;
  readonly stitches: number;
  readonly boosters: readonly BoosterKind[];
  /** Identifiers of items. */
  readonly items: readonly string[];
}

/** Says why a source may not grant a bundle, or nothing if it may. */
// [impl:daily-rewards/fr-011#1]
export function findForbiddenContent(
  source: RewardSource,
  { beads, stitches, boosters, items }: Bundle,
): string | undefined {
  if (![beads, stitches].every((amount) => Number.isSafeInteger(amount) && amount >= 0)) {
    return "an amount is negative or no integer";
  }
  if (beads === 0 && stitches === 0 && boosters.length === 0 && items.length === 0) {
    return "the bundle is empty";
  }
  if (source !== "level" && (beads > 0 || items.length > 0)) {
    return "only a level grants beads and items";
  }
  return undefined;
}

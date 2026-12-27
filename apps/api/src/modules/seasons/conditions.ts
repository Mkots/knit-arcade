import type { Transaction } from "@knit-arcade/database";

/** Whether something is open that can still change the results of a season with this excluded end. */
type ClosingCondition = (tx: Transaction, end: Date) => Promise<boolean>;

type ConditionName = "sessions" | "tournaments" | "events";

/** What a season waits for. `closing` stands for a closing that failed itself. */
export type Obstacle = ConditionName | "closing";

export type ClosingConditions = Readonly<Record<ConditionName, ClosingCondition>>;

/** What a player reached in a season so far. */
export interface SeasonStanding {
  readonly accountId: string;
  /** At least 1. */
  readonly xp: number;
  readonly level: number;
  /** When the present XP were reached. */
  readonly xpReachedAt: Date;
}

export interface SeasonStandings {
  /** Players with XP in the order of their identifiers, beginning after this one. */
  readonly page: (
    tx: Transaction,
    seasonId: string,
    after: string | undefined,
    limit: number,
  ) => Promise<readonly SeasonStanding[]>;
}

export type SeasonOrder = (one: SeasonStanding, other: SeasonStanding) => number;

/**
 * Sessions and tournaments write events with their last change, and an event that causes another one writes it together with its own
 * consumption. So in this order, what was found closed stays closed.
 */
const ORDER = ["sessions", "tournaments", "events"] as const;

/** The first condition that is not met. Each question sees everything that was committed before it. */
// [impl:seasons/fr-005#1]
export async function findOpenCondition(
  tx: Transaction,
  conditions: ClosingConditions,
  end: Date,
): Promise<ConditionName | undefined> {
  for (const name of ORDER) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- their order is what makes the answer true
    if (await conditions[name](tx, end)) return name;
  }
  return undefined;
}

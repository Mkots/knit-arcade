import type { Loyalty } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { describeFailure } from "../../migration-failure.ts";
import { toDay } from "../../utc-day.ts";
import {
  loyaltyMultiplier,
  MAX_MULTIPLIER,
  multiplierOfLevel,
  seasonBefore,
  seasonOf,
} from "../seasons/index.ts";
import type { LoyaltyOptions } from "./dependencies.ts";

type Dependencies = Pick<LoyaltyOptions, "database" | "clock" | "logger" | "levelOf">;

/** What counts for a player now, and what the present level would mean in the next season. */
export async function readOverview(
  dependencies: Dependencies,
  accountId: string,
): Promise<Loyalty> {
  const { database, clock } = dependencies;
  const now = clock();
  const seasonId = seasonOf(now);
  const day = toDay(now);
  const { multiplier, granted } = await database.transaction().execute(async (tx) => ({
    multiplier: await loyaltyMultiplier(tx, accountId, seasonId),
    granted: await hasActiveDay(tx, accountId, day),
  }));
  const { permille, final, level } = multiplier;
  return {
    now: now.toISOString(),
    multiplier: {
      seasonId,
      permille,
      final,
      basedOn: level === null ? null : { seasonId: seasonBefore(seasonId), level },
    },
    activeDay: { day, granted },
    forecast: await readForecast(dependencies, accountId, seasonId),
  };
}

async function hasActiveDay(tx: Transaction, accountId: string, day: string): Promise<boolean> {
  const grant = await tx
    .selectFrom("platform.loyalty_grant")
    .select("id")
    .where("account_id", "=", accountId)
    .where("cause", "=", "active_day")
    .where("cause_id", "=", day)
    .executeTakeFirst();
  return grant !== undefined;
}

/** In a transaction of its own, so that a failure costs nothing but the forecast. */
// [impl:loyalty/fr-013#1]
async function readForecast(
  { database, logger, levelOf }: Dependencies,
  accountId: string,
  seasonId: string,
): Promise<Loyalty["forecast"]> {
  try {
    const level = await database.transaction().execute((tx) => levelOf(tx, accountId, seasonId));
    const permille = multiplierOfLevel(level);
    return { status: "available", level, permille, largest: permille === MAX_MULTIPLIER };
  } catch (error) {
    logger.warn({ failure: describeFailure(error) }, "the level for a forecast cannot be read");
    return { status: "unavailable" };
  }
}

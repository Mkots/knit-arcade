import type { Transaction } from "@knit-arcade/database";

type SeasonState = "upcoming" | "running" | "closing" | "finalized";

interface SeasonResult {
  readonly accountId: string;
  readonly level: number;
  readonly xp: number;
  /** `null` for an account that was blocked at the closing. */
  readonly place: number | null;
}

interface ResultSearch {
  readonly seasonId: string;
  /** Without it, players without a place are included. They come last. */
  readonly upToPlace?: number;
  readonly accountId?: string;
}

/** Where a season stands, or nothing for one that the platform does not know. */
export async function seasonState(
  tx: Transaction,
  seasonId: string,
  now: Date,
): Promise<SeasonState | undefined> {
  const season = await tx
    .selectFrom("platform.season")
    .select(["starts_at", "ends_at", "finalized_at"])
    .where("id", "=", seasonId)
    .executeTakeFirst();
  if (season === undefined) return undefined;
  if (season.finalized_at !== null) return "finalized";
  if (now < season.starts_at) return "upcoming";
  return now < season.ends_at ? "running" : "closing";
}

/** The seasons that have begun and are not finalized, the oldest first. */
export async function openSeasons(tx: Transaction, now: Date): Promise<string[]> {
  const seasons = await tx
    .selectFrom("platform.season")
    .select("id")
    .where("starts_at", "<=", now)
    .where("finalized_at", "is", null)
    .orderBy("id")
    .execute();
  return seasons.map(({ id }) => id);
}

export async function isFinalized(tx: Transaction, seasonId: string): Promise<boolean> {
  const season = await tx
    .selectFrom("platform.season")
    .select("id")
    .where("id", "=", seasonId)
    .where("finalized_at", "is not", null)
    .executeTakeFirst();
  return season !== undefined;
}

/** The last place that somebody still has, or 0. The accounts behind the places before it may have been deleted. */
export async function lastPlace(tx: Transaction, seasonId: string): Promise<number> {
  const last = await tx
    .selectFrom("platform.season_result")
    .select((query) => query.fn.max("place").as("place"))
    .where("season_id", "=", seasonId)
    .executeTakeFirst();
  return last?.place ?? 0;
}

/** The final results in the order of their places. A season that is not finalized has none. */
export async function seasonResults(
  tx: Transaction,
  { seasonId, upToPlace, accountId: onlyAccountId }: ResultSearch,
): Promise<SeasonResult[]> {
  let query = tx
    .selectFrom("platform.season_result as result")
    .innerJoin("platform.season as season", "season.id", "result.season_id")
    .select(["result.account_id", "result.level", "result.xp", "result.place"])
    .where("season.id", "=", seasonId)
    .where("season.finalized_at", "is not", null)
    .orderBy("result.place", (order) => order.asc().nullsLast())
    .orderBy("result.account_id");
  if (upToPlace !== undefined) query = query.where("result.place", "<=", upToPlace);
  if (onlyAccountId !== undefined) {
    query = query.where("result.account_id", "=", onlyAccountId);
  }
  const rows = await query.execute();
  return rows.map(({ account_id: accountId, level, xp, place }) => ({
    accountId,
    level,
    xp,
    place,
  }));
}

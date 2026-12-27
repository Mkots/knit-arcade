import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import type { SeasonStandings } from "../seasons/index.ts";
import { levelForXp } from "./levels.ts";

/** The XP of a player in a season, 0 without an award. */
export async function readSeasonXp(
  tx: Transaction,
  accountId: string,
  seasonId: string,
): Promise<number> {
  const progress = await tx
    .selectFrom("platform.season_progress")
    .select("xp")
    .where("account_id", "=", accountId)
    .where("season_id", "=", seasonId)
    .executeTakeFirst();
  return progress?.xp ?? 0;
}

/** The level of a player in a season, 1 without XP. */
export const levelOf = async (
  tx: Transaction,
  accountId: string,
  seasonId: string,
): Promise<number> => levelForXp(await readSeasonXp(tx, accountId, seasonId));

interface SeasonXp {
  readonly accountId: string;
  readonly xp: number;
  /** When the present XP were reached. */
  readonly xpReachedAt: Date;
}

interface XpSearch {
  readonly seasonId: string;
  readonly accountIds?: readonly string[];
  /** Accounts that are treated as if they had no XP. */
  readonly exclude?: readonly string[];
  /** The number of places to leave out at the start. */
  readonly offset?: number;
  readonly limit?: number;
}

/** Players with their XP in the order of the season ranking. */
export async function seasonXp(
  tx: Transaction,
  { seasonId, accountIds, exclude = [], offset = 0, limit }: XpSearch,
): Promise<SeasonXp[]> {
  let query = tx
    .selectFrom("platform.season_progress")
    .select(["account_id as accountId", "xp", "xp_reached_at as xpReachedAt"])
    .where("season_id", "=", seasonId)
    .where(sql<boolean>`account_id <> all(${exclude}::uuid[])`)
    .orderBy("xp", "desc")
    .orderBy("xp_reached_at")
    .orderBy("account_id")
    .offset(offset);
  if (accountIds !== undefined) {
    query = query.where(sql<boolean>`account_id = any(${accountIds}::uuid[])`);
  }
  if (limit !== undefined) query = query.limit(limit);
  return query.execute();
}

/** The place of a player among those who are not excluded, or nothing without XP. */
export async function seasonXpPlace(
  tx: Transaction,
  {
    seasonId,
    accountId,
    exclude = [],
  }: Pick<XpSearch, "seasonId" | "exclude"> & { readonly accountId: string },
): Promise<number | undefined> {
  const [own] = await seasonXp(tx, { seasonId, accountIds: [accountId], exclude });
  if (own === undefined) return undefined;
  const { count } = await tx
    .selectFrom("platform.season_progress")
    .select((query) => query.fn.countAll<string>().as("count"))
    .where("season_id", "=", seasonId)
    .where(sql<boolean>`account_id <> all(${exclude}::uuid[])`)
    .where(
      sql<boolean>`(-xp, xp_reached_at, account_id) < (${-own.xp}::integer, ${own.xpReachedAt}::timestamptz, ${accountId}::uuid)`,
    )
    .executeTakeFirstOrThrow();
  return Number(count) + 1;
}

/** All players of a season with their levels, for its closing. */
export const seasonStandings: SeasonStandings = {
  page: async (tx, seasonId, after, limit) => {
    let query = tx
      .selectFrom("platform.season_progress")
      .select(["account_id as accountId", "xp", "xp_reached_at as xpReachedAt"])
      .where("season_id", "=", seasonId)
      .orderBy("account_id")
      .limit(limit);
    if (after !== undefined) query = query.where("account_id", ">", after);
    const rows = await query.execute();
    return rows.map(({ accountId, xp, xpReachedAt }) => ({
      accountId,
      xp,
      level: levelForXp(xp),
      xpReachedAt,
    }));
  },
};

import type { XpSource } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import { effectiveBooster, PLAIN_PERMILLE } from "../daily-rewards/index.ts";
import { isFinalized, seasonOf } from "../seasons/index.ts";
import type { ProgressionOptions } from "./dependencies.ts";
import { grantLevels, type LevelReward } from "./level-rewards.ts";
import { levelForXp } from "./levels.ts";
import { isPossibleAmount } from "./xp-amounts.ts";

type AwardDependencies = Pick<
  ProgressionOptions,
  "clock" | "logger" | "reportError" | "lockAccount" | "lockWallets" | "grantBundle" | "publish"
>;

export interface XpCause {
  readonly accountId: string;
  readonly source: XpSource;
  /** Names the cause within the account and the source. Each one counts once. */
  readonly sourceId: string;
  /** Before a booster, which only counts for a session. */
  readonly baseXp: number;
  /** The instant of the cause. It decides about the season and the booster. */
  readonly occurredAt: Date;
}

export interface AwardedXp {
  readonly status: "awarded";
  /** The cause counted before, and nothing changed now. */
  readonly repeated: boolean;
  readonly xp: number;
  readonly boosterPermille: number;
  /** The XP of the season after this award. */
  readonly seasonXp: number;
  readonly level: number;
  /** What the player got for the levels that this award reached, the lowest first. */
  readonly levels: readonly LevelReward[];
}

export type AwardResult = AwardedXp | { readonly status: "account_closed" };

/** A caller broke the rules of the entrance. It is no answer for a player, and undoes the whole operation. */
class XpDefect extends Error {
  override readonly name = "XpDefect";
  readonly code: "invalid_award" | "award_conflict" | "season_final";

  constructor(code: XpDefect["code"], { source, sourceId }: XpCause) {
    super(`${code}: ${source} ${sourceId}`);
    this.code = code;
  }
}

/**
 * The only way to XP. Counts a cause once, and grants every level that it reaches, as a part of the transaction of its caller. A caller that
 * takes any other lock before has to lock the account first.
 */
// [impl:progression/fr-013#1]
export async function awardXp(
  tx: Transaction,
  dependencies: AwardDependencies,
  cause: XpCause,
): Promise<AwardResult> {
  const { clock, logger, reportError, lockAccount, lockWallets } = dependencies;
  const { accountId, source, sourceId, baseXp, occurredAt } = cause;
  if (!isPossibleAmount(source, baseXp)) throw new XpDefect("invalid_award", cause);
  // All awards of a player follow each other from here on.
  // [impl:progression/fr-012#1]
  if ((await lockAccount(tx, accountId)) === "closed") return { status: "account_closed" };
  // In any case, because only a later step shows whether a level pays beads.
  await lockWallets(tx, [accountId]);
  const now = clock();

  const earlier = await findAward(tx, cause);
  if (earlier !== undefined) return earlier;
  // [impl:progression/fr-007#1]
  const seasonId = seasonOf(occurredAt);
  // [impl:progression/fr-014#1]
  if (await isFinalized(tx, seasonId)) {
    const defect = new XpDefect("season_final", cause);
    logger.error({ source, sourceId, season: seasonId }, "xp refused");
    reportError(defect, sourceId);
    throw defect;
  }

  const boosterPermille =
    source === "session" ? await effectiveBooster(tx, accountId, "xp", occurredAt) : PLAIN_PERMILLE;
  const xp = Math.floor((baseXp * boosterPermille) / PLAIN_PERMILLE);
  const seasonXp = await raiseProgress(tx, { accountId, seasonId, xp, now });
  await tx
    .insertInto("platform.xp_award")
    .values({
      account_id: accountId,
      source,
      source_id: sourceId,
      season_id: seasonId,
      base_xp: baseXp,
      booster_permille: boosterPermille,
      xp,
      season_xp: seasonXp,
      occurred_at: occurredAt,
      awarded_at: now,
    })
    .execute();
  const level = levelForXp(seasonXp);
  const levels = await grantLevels(tx, dependencies, {
    accountId,
    seasonId,
    before: levelForXp(seasonXp - xp),
    after: level,
    source,
    sourceId,
    occurredAt,
    now,
  });
  const awarded = { xp, boosterPermille, seasonXp, level, levels };
  await publishAward(tx, dependencies, cause, { seasonId, ...awarded });
  logger.debug({ source, season: seasonId }, "xp awarded");
  return { status: "awarded", repeated: false, ...awarded };
}

/** The first result of a cause, whatever happened since then. */
// [impl:progression/fr-006#1]
async function findAward(tx: Transaction, cause: XpCause): Promise<AwardedXp | undefined> {
  const { accountId, source, sourceId, baseXp, occurredAt } = cause;
  const award = await tx
    .selectFrom("platform.xp_award")
    .select(["base_xp", "occurred_at", "booster_permille", "xp", "season_xp"])
    .where("account_id", "=", accountId)
    .where("source", "=", source)
    .where("source_id", "=", sourceId)
    .executeTakeFirst();
  if (award === undefined) return undefined;
  if (award.base_xp !== baseXp || award.occurred_at.getTime() !== occurredAt.getTime()) {
    throw new XpDefect("award_conflict", cause);
  }
  const rewards = await tx
    .selectFrom("platform.level_reward")
    .select(["level", "item_id as itemId", "item_compensated as isCompensated"])
    .where("account_id", "=", accountId)
    .where("award_source", "=", source)
    .where("award_source_id", "=", sourceId)
    .orderBy("level")
    .execute();
  return {
    status: "awarded",
    repeated: true,
    xp: award.xp,
    boosterPermille: award.booster_permille,
    seasonXp: award.season_xp,
    level: levelForXp(award.season_xp),
    levels: rewards,
  };
}

interface Raise {
  readonly accountId: string;
  readonly seasonId: string;
  readonly xp: number;
  readonly now: Date;
}

/** Returns the new XP of the season. */
async function raiseProgress(
  tx: Transaction,
  { accountId, seasonId, xp, now }: Raise,
): Promise<number> {
  const progress = await tx
    .insertInto("platform.season_progress")
    .values({ account_id: accountId, season_id: seasonId, xp, xp_reached_at: now })
    .onConflict((conflict) =>
      conflict.columns(["account_id", "season_id"]).doUpdateSet({
        xp: sql`season_progress.xp + excluded.xp`,
        xp_reached_at: now,
      }),
    )
    .returning("xp")
    .executeTakeFirstOrThrow();
  return progress.xp;
}

interface PublishedAward extends Pick<AwardedXp, "xp" | "seasonXp" | "levels"> {
  readonly seasonId: string;
}

// [impl:progression/fr-017#1]
async function publishAward(
  tx: Transaction,
  { publish }: Pick<AwardDependencies, "publish">,
  { accountId, source, sourceId, occurredAt }: XpCause,
  { seasonId, xp, seasonXp, levels }: PublishedAward,
): Promise<void> {
  const envelope = { version: 1, occurredAt, accountId };
  const payload = { seasonId, source, sourceId };
  await publish(tx, { ...envelope, name: "xp.awarded", payload: { ...payload, xp, seasonXp } });
  for (const { level } of levels) {
    // Their order is that of the levels.
    // oxlint-disable-next-line no-await-in-loop
    await publish(tx, { ...envelope, name: "level.reached", payload: { ...payload, level } });
  }
}

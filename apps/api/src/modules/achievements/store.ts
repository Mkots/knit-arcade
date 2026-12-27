import {
  type AchievementDocument,
  achievementDocumentSchema,
  achievementMetricSchema,
  ACHIEVEMENT_TIERS,
  type AchievementTier,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { z } from "zod";

import type { AchievementRule, Advance, ProgressOfPlayer } from "./rules.ts";

const { title: titleSchema, description: descriptionSchema } = achievementDocumentSchema.shape;
const { picture: pictureSchema } = achievementDocumentSchema.shape;
const tierSchema = z.enum(ACHIEVEMENT_TIERS);

type Texts = Pick<AchievementDocument, "title" | "description" | "picture" | "sortOrder">;

/** A definition that was accepted, also if it is withdrawn by now. */
export interface StoredAchievement extends AchievementRule, Texts {}

export async function readAchievements(tx: Transaction): Promise<StoredAchievement[]> {
  const rows = await tx.selectFrom("platform.achievement_definition").selectAll().execute();
  return rows.map((row) => ({
    id: row.id,
    metric: achievementMetricSchema.parse(row.metric),
    gameId: row.game_id,
    minimumPerformance: row.minimum_performance,
    period: readPeriod(row),
    thresholds: { bronze: row.bronze, silver: row.silver, gold: row.gold },
    countsFrom: row.counts_from,
    withdrawnAt: row.withdrawn_at,
    title: titleSchema.parse(row.title),
    description: descriptionSchema.parse(row.description),
    picture: pictureSchema.parse(row.picture),
    sortOrder: row.sort_order,
  }));
}

interface PeriodColumns {
  readonly period: string;
  readonly starts_at: Date | null;
  readonly ends_at: Date | null;
}

/** The constraints of the table demand both ends of a window. */
function readPeriod({ period, starts_at: startsAt, ends_at: endsAt }: PeriodColumns) {
  if (startsAt !== null && endsAt !== null) return { kind: "window", startsAt, endsAt } as const;
  return { kind: period === "season" ? "season" : "permanent" } as const;
}

const keyOf = (...parts: readonly string[]): string => parts.join(" ");

/** Everything that one account has reached so far. Whoever changes it holds the lock of the account. */
export async function readProgress(tx: Transaction, accountId: string): Promise<ProgressOfPlayer> {
  const values = await tx
    .selectFrom("platform.achievement_progress")
    .select(["achievement_id", "period_key", "value"])
    .where("account_id", "=", accountId)
    .execute();
  const marks = await tx
    .selectFrom("platform.achievement_mark")
    .select(["achievement_id", "period_key", "mark"])
    .where("account_id", "=", accountId)
    .execute();
  const known = new Map(
    values.map(({ achievement_id: id, period_key: period, value }) => [keyOf(id, period), value]),
  );
  const counted = new Set(
    marks.map(({ achievement_id: id, period_key: period, mark }) => keyOf(id, period, mark)),
  );
  return {
    valueOf: (id, period) => known.get(keyOf(id, period)) ?? 0,
    hasMark: (id, period, mark) => counted.has(keyOf(id, period, mark)),
  };
}

interface TierCause {
  readonly accountId: string;
  readonly occurredAt: Date;
  readonly gameSessionId: string | null;
}

/** Stores a value with what was counted for it and the tiers that it reached. */
// [impl:achievements/fr-006#1]
export async function storeAdvance(
  tx: Transaction,
  { achievementId, periodKey, value, mark, tiers }: Advance,
  { accountId, occurredAt, gameSessionId }: TierCause,
): Promise<void> {
  const place = { account_id: accountId, achievement_id: achievementId, period_key: periodKey };
  await tx
    .insertInto("platform.achievement_progress")
    .values({ ...place, value })
    .onConflict((conflict) =>
      conflict.columns(["account_id", "achievement_id", "period_key"]).doUpdateSet({ value }),
    )
    .execute();
  if (mark !== null) {
    await tx
      .insertInto("platform.achievement_mark")
      .values({ ...place, mark })
      .execute();
  }
  if (tiers.length === 0) return;
  await tx
    .insertInto("platform.achievement_tier")
    .values(
      tiers.map((tier) => ({
        ...place,
        tier,
        unlocked_at: occurredAt,
        game_session_id: gameSessionId,
      })),
    )
    .execute();
}

export interface UnlockedTier {
  readonly achievementId: string;
  readonly periodKey: string;
  readonly tier: AchievementTier;
  readonly unlockedAt: Date;
  readonly gameSessionId: string | null;
}

export async function readTiers(tx: Transaction, accountId: string): Promise<UnlockedTier[]> {
  const rows = await tx
    .selectFrom("platform.achievement_tier")
    .selectAll()
    .where("account_id", "=", accountId)
    .execute();
  return rows.map((row) => ({
    achievementId: row.achievement_id,
    periodKey: row.period_key,
    tier: tierSchema.parse(row.tier),
    unlockedAt: row.unlocked_at,
    gameSessionId: row.game_session_id,
  }));
}

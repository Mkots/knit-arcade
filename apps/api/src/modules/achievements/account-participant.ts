import { sql } from "kysely";

import type { AccountParticipant } from "../identity/index.ts";

const ENGLISH_TITLE = sql<string>`definition.title ->> 'en'`.as("achievement");

/** Exports and deletes what a player reached. A new account needs nothing. */
// [impl:achievements/fr-018#1]
export const achievementsParticipant: AccountParticipant = {
  name: "achievements",
  async closeAccount(tx, accountId) {
    await tx.deleteFrom("platform.achievement_tier").where("account_id", "=", accountId).execute();
    await tx.deleteFrom("platform.achievement_mark").where("account_id", "=", accountId).execute();
    await tx
      .deleteFrom("platform.achievement_progress")
      .where("account_id", "=", accountId)
      .execute();
  },
  async exportAccount(tx, accountId) {
    const progress = await tx
      .selectFrom("platform.achievement_progress as progress")
      .innerJoin("platform.achievement_definition as definition", "definition.id", "achievement_id")
      .select([ENGLISH_TITLE, "progress.period_key as period", "progress.value"])
      .where("progress.account_id", "=", accountId)
      .orderBy("definition.sort_order")
      .orderBy("definition.id")
      .orderBy("progress.period_key")
      .execute();
    const tiers = await tx
      .selectFrom("platform.achievement_tier as unlocked")
      .innerJoin("platform.achievement_definition as definition", "definition.id", "achievement_id")
      .select([
        ENGLISH_TITLE,
        "unlocked.period_key as period",
        "unlocked.tier",
        "unlocked.unlocked_at",
      ])
      .where("unlocked.account_id", "=", accountId)
      .orderBy("unlocked.unlocked_at")
      .orderBy("definition.sort_order")
      .orderBy("definition.id")
      .orderBy("unlocked.tier")
      .execute();
    return {
      progress,
      tiers: tiers.map(({ achievement, period, tier, unlocked_at: at }) => ({
        achievement,
        period,
        tier,
        unlockedAt: at.toISOString(),
      })),
    };
  },
};

import type { AccountParticipant } from "../identity/index.ts";
import { levelForXp } from "./levels.ts";

/** Exports and deletes the XP and the levels of a player. A new account needs nothing. */
// [impl:progression/fr-018#1]
export const progressionParticipant: AccountParticipant = {
  name: "progression",
  async closeAccount(tx, accountId) {
    await tx.deleteFrom("platform.level_reward").where("account_id", "=", accountId).execute();
    await tx.deleteFrom("platform.xp_award").where("account_id", "=", accountId).execute();
    await tx.deleteFrom("platform.season_progress").where("account_id", "=", accountId).execute();
  },
  async exportAccount(tx, accountId) {
    const seasons = await tx
      .selectFrom("platform.season_progress")
      .select(["season_id", "xp", "xp_reached_at"])
      .where("account_id", "=", accountId)
      .orderBy("season_id")
      .execute();
    const awards = await tx
      .selectFrom("platform.xp_award")
      .select(["season_id", "source", "source_id", "base_xp", "booster_permille", "xp"])
      .select("occurred_at")
      .where("account_id", "=", accountId)
      .orderBy("awarded_at")
      .orderBy("source")
      .orderBy("source_id")
      .execute();
    const rewards = await tx
      .selectFrom("platform.level_reward as reward")
      .leftJoin("platform.item as item", "item.id", "reward.item_id")
      .select(["reward.season_id", "reward.level", "reward.item_compensated", "item.name"])
      .select("reward.granted_at")
      .where("reward.account_id", "=", accountId)
      .orderBy("reward.season_id")
      .orderBy("reward.level")
      .execute();
    return {
      seasons: seasons.map(({ season_id: season, xp, xp_reached_at: at }) => ({
        season,
        level: levelForXp(xp),
        xp,
        reachedAt: at.toISOString(),
      })),
      awards: awards.map((award) => ({
        season: award.season_id,
        source: award.source,
        sourceId: award.source_id,
        xpWithoutBooster: award.base_xp,
        boosterPermille: award.booster_permille,
        xp: award.xp,
        occurredAt: award.occurred_at.toISOString(),
      })),
      levelRewards: rewards.map((reward) => ({
        season: reward.season_id,
        level: reward.level,
        item: reward.name,
        itemCompensated: reward.item_compensated,
        grantedAt: reward.granted_at.toISOString(),
      })),
    };
  },
};

import type { AccountParticipant } from "../identity/index.ts";
import { dayAsText } from "./calendar.ts";

/** Exports and deletes the days, bundles and boosters of a player. A new account needs nothing. */
export const rewardsParticipant: AccountParticipant = {
  name: "rewards",
  // [impl:daily-rewards/fr-020#1]
  async closeAccount(tx, accountId) {
    await tx.deleteFrom("platform.calendar_day").where("account_id", "=", accountId).execute();
    await tx.deleteFrom("platform.booster").where("account_id", "=", accountId).execute();
    await tx.deleteFrom("platform.reward_grant").where("account_id", "=", accountId).execute();
  },
  // [impl:daily-rewards/fr-019#1]
  async exportAccount(tx, accountId) {
    const days = await tx
      .selectFrom("platform.calendar_day")
      .select([dayAsText.as("dayText"), "way", "price"])
      .select("received_at")
      .where("account_id", "=", accountId)
      .orderBy("day")
      .execute();
    const bundles = await tx
      .selectFrom("platform.reward_grant")
      .select(["source", "beads", "stitches", "boosters", "items", "occurred_at", "granted_at"])
      .where("account_id", "=", accountId)
      .orderBy("granted_at")
      .orderBy("source")
      .orderBy("source_key")
      .execute();
    const boosters = await tx
      .selectFrom("platform.booster")
      .select(["kind", "starts_at", "ends_at"])
      .where("account_id", "=", accountId)
      .orderBy("starts_at")
      .orderBy("kind")
      .execute();
    return {
      calendar: days.map(({ dayText: day, way, price, received_at: at }) => ({
        day,
        way,
        priceInStitches: price,
        receivedAt: at.toISOString(),
      })),
      bundles: bundles.map(({ occurred_at: occurredAt, granted_at: grantedAt, ...content }) =>
        Object.assign(content, {
          occurredAt: occurredAt.toISOString(),
          grantedAt: grantedAt.toISOString(),
        }),
      ),
      boosters: boosters.map(({ kind, starts_at: startsAt, ends_at: endsAt }) => ({
        kind,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
      })),
    };
  },
};

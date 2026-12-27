import type { AccountParticipant } from "../identity/index.ts";
import { describeGrant, selectGrants } from "./list.ts";

/** Exports and deletes the grants of a player. Whatever is finalized later finds a closed account and grants nothing. */
// [impl:loyalty/fr-019#1]
export const loyaltyParticipant: AccountParticipant = {
  name: "loyalty",
  async closeAccount(tx, accountId) {
    await tx.deleteFrom("platform.loyalty_grant").where("account_id", "=", accountId).execute();
  },
  async exportAccount(tx, accountId) {
    const rows = await selectGrants(tx, accountId).execute();
    return rows.map((row) =>
      Object.assign(describeGrant(row), {
        causeId: row.cause_id,
        seasonId: row.season_id,
        createdAt: row.created_at.toISOString(),
      }),
    );
  },
};

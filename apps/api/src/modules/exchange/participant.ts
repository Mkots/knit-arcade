import type { AccountParticipant } from "../identity/index.ts";

/** Forgets the exchanges of a deleted account. The export has them already, as transactions of the wallet. */
export const exchangeParticipant: AccountParticipant = {
  name: "exchange",
  async closeAccount(tx, accountId) {
    await tx.deleteFrom("platform.currency_exchange").where("account_id", "=", accountId).execute();
  },
};

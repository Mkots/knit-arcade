import type { Transaction } from "@knit-arcade/database";

import { postTransaction } from "./post.ts";

export const EMAIL_BONUS = 500;

/** The bonus for a confirmed address. The key only has the account, so another address later gives nothing. */
// [impl:wallet/fr-009#1]
export function createEmailBonus(clock: () => Date) {
  return async (tx: Transaction, accountId: string): Promise<{ readonly granted: boolean }> => {
    const { replayed } = await postTransaction(tx, clock, {
      key: `account:${accountId}:email-bonus`,
      kind: "email_bonus",
      reference: { type: "account", id: accountId },
      postings: [
        { side: "issuance", currency: "beads", amount: -EMAIL_BONUS },
        { side: "player", accountId, currency: "beads", amount: EMAIL_BONUS },
      ],
    });
    return { granted: !replayed };
  };
}

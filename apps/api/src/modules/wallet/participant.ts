import type { Transaction } from "@knit-arcade/database";

import type { AccountParticipant } from "../identity/index.ts";
import { nameSubjects, readWholeHistory, type SubjectNames } from "./history.ts";
import type { Posting } from "./kinds.ts";
import { postTransaction } from "./post.ts";
import { balances, createWalletRow, lockWallet } from "./wallets.ts";

export const STARTING_BEADS = 1000;

/** Creates, closes and exports the wallet together with its account. */
export function createWalletParticipant(
  clock: () => Date,
  names: SubjectNames,
): AccountParticipant {
  return {
    name: "wallet",
    accountCreated: (tx, account) => openWallet(tx, account),
    closeAccount: (tx, accountId) => closeWallet(tx, clock, accountId),
    exportAccount: (tx, accountId) => exportWallet(tx, names, accountId),
  };
}

/** Without this transaction, the registration is undone as a whole. */
// [impl:wallet/fr-008#1]
async function openWallet(
  tx: Transaction,
  { accountId, registeredAt }: { readonly accountId: string; readonly registeredAt: Date },
): Promise<void> {
  await createWalletRow(tx, accountId);
  await postTransaction(tx, () => registeredAt, {
    key: `account:${accountId}:starting-grant`,
    kind: "starting_grant",
    reference: { type: "account", id: accountId },
    postings: [
      { side: "issuance", currency: "beads", amount: -STARTING_BEADS },
      { side: "player", accountId, currency: "beads", amount: STARTING_BEADS },
    ],
  });
}

/** Leaves neither value nor personal data, and lets nothing in afterwards. The recorded transactions stay. */
// [impl:wallet/fr-017#1]
async function closeWallet(tx: Transaction, clock: () => Date, accountId: string): Promise<void> {
  const wallet = await lockWallet(tx, accountId);
  if (wallet === undefined || wallet.isClosed) return;
  const now = clock();
  const postings = (["beads", "stitches"] as const).flatMap((currency): Posting[] => {
    const amount = wallet[currency];
    if (amount === 0) return [];
    return [
      { side: "player", accountId, currency, amount: -amount },
      { side: "sink", currency, amount },
    ];
  });
  if (postings.length > 0) {
    await postTransaction(tx, () => now, {
      key: `account:${accountId}:closure`,
      kind: "account_closure",
      reference: { type: "account", id: accountId },
      postings,
    });
  }
  await tx
    .updateTable("platform.wallet")
    .set({ closed_at: now })
    .where("account_id", "=", accountId)
    .execute();
  await tx.deleteFrom("platform.wallet_refill").where("account_id", "=", accountId).execute();
  // The reason is free text and may speak about people.
  await tx
    .updateTable("platform.wallet_correction as correction")
    .from("platform.ledger_transaction as recorded")
    .set({ reason: null })
    .whereRef("recorded.id", "=", "correction.transaction_id")
    .where("recorded.account_id", "=", accountId)
    .execute();
}

// [impl:wallet/fr-019#1]
async function exportWallet(tx: Transaction, names: SubjectNames, accountId: string) {
  const { beads, stitches } = await balances(tx, accountId);
  const items = await readWholeHistory(tx, accountId);
  return { beads, stitches, transactions: await nameSubjects(tx, names, { items, locale: "en" }) };
}

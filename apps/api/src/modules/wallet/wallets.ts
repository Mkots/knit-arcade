import type { Currency } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

export type Balances = Readonly<Record<Currency, number>>;

export interface LockedWallet extends Balances {
  readonly lastSequence: number;
  readonly isClosed: boolean;
}

/** The driver returns large integers as text, so that nothing is lost without a sign. */
export function toNumber(value: string): number {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new RangeError(`${value} is too large for a balance`);
  return number;
}

/**
 * Locks wallets until the end of the transaction. The common order keeps two operations from waiting for each other. An operation
 * that decides something before it posts, or that posts for several players, starts with it.
 */
export async function lockWallets(tx: Transaction, accountIds: readonly string[]): Promise<void> {
  if (accountIds.length === 0) return;
  await tx
    .selectFrom("platform.wallet")
    .select("account_id")
    .where("account_id", "in", accountIds)
    .orderBy("account_id")
    .forUpdate()
    .execute();
}

export async function lockWallet(
  tx: Transaction,
  accountId: string,
): Promise<LockedWallet | undefined> {
  const row = await tx
    .selectFrom("platform.wallet")
    .select(["beads", "stitches", "last_sequence", "closed_at"])
    .where("account_id", "=", accountId)
    .forUpdate()
    .executeTakeFirst();
  return (
    row && {
      beads: toNumber(row.beads),
      stitches: toNumber(row.stitches),
      lastSequence: toNumber(row.last_sequence),
      isClosed: row.closed_at !== null,
    }
  );
}

/** Reads without a lock. Call `lockWallets` before if a decision depends on it. */
export async function balances(tx: Transaction, accountId: string): Promise<Balances> {
  const row = await tx
    .selectFrom("platform.wallet")
    .select(["beads", "stitches"])
    .where("account_id", "=", accountId)
    .executeTakeFirst();
  if (row === undefined) throw new Error("There is no wallet for this account");
  return { beads: toNumber(row.beads), stitches: toNumber(row.stitches) };
}

/** Every account has one from its creation on. */
// [impl:wallet/fr-001#1]
export async function createWalletRow(tx: Transaction, accountId: string): Promise<void> {
  await tx
    .insertInto("platform.wallet")
    .values({ account_id: accountId, beads: 0, stitches: 0 })
    .execute();
}

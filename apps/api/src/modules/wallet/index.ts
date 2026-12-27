import { createAdjustBalance, transactionsForAdmin } from "./administration.ts";
import { createEmailBonus } from "./email-bonus.ts";
import type { SubjectNames } from "./history.ts";
import { createWalletParticipant } from "./participant.ts";
import { createPost } from "./post.ts";
import { balances, lockWallets } from "./wallets.ts";

export { createBooksCheck } from "./check.ts";
export { LedgerDefect } from "./errors.ts";
export type { SubjectNames } from "./history.ts";
export { type Kind, KINDS, type PostableKind, type Posting } from "./kinds.ts";
export type { LedgerEntry, Posted } from "./post.ts";
export { createWalletRoutes, type WalletRoutesOptions } from "./routes.ts";

interface WalletOptions {
  readonly clock: () => Date;
  /** The names of games, tournaments and items, from the modules that own them. */
  readonly names: SubjectNames;
}

/**
 * The functions of the ledger for other modules, as specs/008-wallet/contracts/ledger.md describes them. They take part in the
 * transaction of their caller and never open or end one.
 */
export type WalletFunctions = ReturnType<typeof createWallet>;

export function createWallet({ clock, names }: WalletOptions) {
  return {
    /** The only way to change a balance. */
    post: createPost(clock),
    lockWallets,
    balances,
    grantEmailBonus: createEmailBonus(clock),
    adjustBalance: createAdjustBalance(clock),
    transactionsForAdmin,
    walletParticipant: createWalletParticipant(clock, names),
  };
}

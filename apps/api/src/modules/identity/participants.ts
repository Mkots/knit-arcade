import type { Transaction } from "@knit-arcade/database";

/**
 * A module whose data belongs to players. It takes part in the transactions of this module, so an account and its data are
 * created, exported and deleted together. The composition root passes the participants in their order.
 */
export interface AccountParticipant {
  /** The key of its data in an export. */
  readonly name: string;
  /** Called after the account exists. An error undoes the registration. */
  accountCreated?(
    tx: Transaction,
    account: { readonly accountId: string; readonly registeredAt: Date },
  ): Promise<void>;
  /** Called before a deletion with the account locked. A code such as `open_game_session` refuses it. */
  mayClose?(tx: Transaction, accountId: string): Promise<string | undefined>;
  /** Removes personal data. Called after all participants agreed, in the common order of locks. */
  closeAccount(tx: Transaction, accountId: string): Promise<void>;
  /** Returns a JSON value in a read-only transaction. Without this member, the export has no entry for the module. */
  exportAccount?(tx: Transaction, accountId: string): Promise<unknown>;
}

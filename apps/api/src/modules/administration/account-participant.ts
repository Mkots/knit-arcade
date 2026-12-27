import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

/**
 * Erases what the audit says about a person when their account is deleted, in the transaction of the deletion. Who did what and
 * when stays, and so does the identifier, which leads to nobody any more.
 */
// [impl:content-management/fr-021#1]
export function createAuditParticipant(clock: () => Date) {
  return {
    name: "administration",
    closeAccount: async (tx: Transaction, accountId: string): Promise<void> => {
      // The database allows exactly this change of an entry.
      await sql`
        update platform.admin_audit_entry
        set reason = null, reason_erased_at = ${clock()}, details = details - 'nickname' - 'email'
        where target_type = 'player' and target_id = ${accountId} and reason_erased_at is null
          and (reason is not null or details ?| array['nickname', 'email'])`.execute(tx);
    },
  };
}

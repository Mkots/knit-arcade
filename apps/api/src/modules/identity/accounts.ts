import type { Account } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import { Refusal } from "../../refusal.ts";

type Lock = "active" | "blocked" | "closed";

interface PublicAccount {
  readonly accountId: string;
  readonly nickname: string;
  /** `YYYY-MM` in UTC. */
  readonly registrationMonth: string;
}

/** What other modules may ask about accounts. Each function works in the transaction of its caller. */
export interface Accounts {
  /** Locks the account until the end of the transaction, and refuses if it is blocked or deleted. */
  requireActiveAccount(tx: Transaction, accountId: string): Promise<{ registeredAt: Date }>;
  /** Locks the account whatever its state. */
  lockAccount(tx: Transaction, accountId: string): Promise<Lock>;
  /** At most 100 accounts that may be shown now. Blocked and deleted ones are missing. */
  publicAccounts(
    tx: Transaction,
    search: { readonly accountIds: readonly string[] } | { readonly nickname: string },
  ): Promise<PublicAccount[]>;
}

const MAX_PUBLIC_ACCOUNTS = 100;

export function createAccounts(clock: () => Date): Accounts {
  return {
    requireActiveAccount: async (tx, accountId) => {
      const account = await lockRow(tx, accountId);
      if (account === undefined) {
        throw new Refusal(401, "sign_in_required", "The operation needs a player");
      }
      await refuseBlocked(tx, accountId, clock());
      return { registeredAt: account.registeredAt };
    },
    lockAccount: async (tx, accountId) => {
      if ((await lockRow(tx, accountId)) === undefined) return "closed";
      return (await findBlock(tx, accountId, clock())) === undefined ? "active" : "blocked";
    },
    publicAccounts: async (tx, search) => {
      if ("accountIds" in search && search.accountIds.length > MAX_PUBLIC_ACCOUNTS) {
        throw new Error(`At most ${MAX_PUBLIC_ACCOUNTS} accounts can be read at once`);
      }
      if ("accountIds" in search && search.accountIds.length === 0) return [];
      const now = clock();
      const accounts = await tx
        .selectFrom("platform.account as account")
        .select(["account.id", "account.nickname", "account.registered_at"])
        .where((query) =>
          "nickname" in search
            ? query("account.nickname_key", "=", search.nickname.toLowerCase())
            : query("account.id", "in", search.accountIds),
        )
        .where("account.closed_at", "is", null)
        .where(sql<boolean>`not ${isBlocked(sql.ref("account.id"), now)}`)
        .execute();
      return accounts.flatMap(({ id, nickname, registered_at: registeredAt }) =>
        nickname === null || registeredAt === null
          ? []
          : [
              {
                accountId: id,
                nickname,
                registrationMonth: registeredAt.toISOString().slice(0, 7),
              },
            ],
      );
    },
  };
}

/** Whether a block is in force at an instant. It starts at its first instant and ends before its last one. */
export function isBlocked(accountId: ReturnType<typeof sql.ref>, instant: Date) {
  return sql<boolean>`exists (
    select from platform.account_block as block
    where block.account_id = ${accountId} and block.lifted_at is null
      and block.starts_at <= ${instant} and (block.ends_at is null or block.ends_at > ${instant})
  )`;
}

async function findBlock(
  tx: Transaction,
  accountId: string,
  instant: Date,
): Promise<{ endsAt: Date | null } | undefined> {
  const block = await tx
    .selectFrom("platform.account_block")
    .select("ends_at")
    .where("account_id", "=", accountId)
    .where("lifted_at", "is", null)
    .where("starts_at", "<=", instant)
    .where((query) => query.or([query("ends_at", "is", null), query("ends_at", ">", instant)]))
    .executeTakeFirst();
  return block && { endsAt: block.ends_at };
}

/** Refuses the operation while a block is in force, and says until when. The reason stays with the administrators. */
export async function refuseBlocked(
  tx: Transaction,
  accountId: string,
  instant: Date,
): Promise<void> {
  const block = await findBlock(tx, accountId, instant);
  if (block === undefined) return;
  const blockedUntil = block.endsAt?.toISOString() ?? null;
  throw new Refusal(403, "account_blocked", "The account is blocked", {
    details: { blockedUntil },
  });
}

/** Locks an account that is not deleted. Everything that changes an account waits here for the operation before. */
export async function lockRow(
  tx: Transaction,
  accountId: string,
): Promise<{ registeredAt: Date; passwordHash: string } | undefined> {
  const account = await tx
    .selectFrom("platform.account")
    .select(["registered_at", "password_hash"])
    .where("id", "=", accountId)
    .forUpdate()
    .executeTakeFirst();
  // A deletion leaves only the identifier, so both are missing together.
  if (account === undefined || account.registered_at === null || account.password_hash === null) {
    return undefined;
  }
  return { registeredAt: account.registered_at, passwordHash: account.password_hash };
}

/** The account as its player sees it, or nothing if it is deleted. */
export async function readAccount(
  database: Database,
  accountId: string,
): Promise<Account | undefined> {
  const row = await database
    .selectFrom("platform.account as account")
    .leftJoin("platform.email_change as change", "change.account_id", "account.id")
    .select([
      "account.nickname",
      "account.email",
      "account.email_confirmed_at",
      "account.registered_at",
      "change.email as pending_email",
    ])
    .where("account.id", "=", accountId)
    .executeTakeFirst();
  if (!row || row.nickname === null || row.email === null || row.registered_at === null) {
    return undefined;
  }
  return {
    nickname: row.nickname,
    email: row.email,
    emailConfirmed: row.email_confirmed_at !== null,
    pendingEmail: row.pending_email,
    registeredAt: row.registered_at.toISOString(),
  };
}

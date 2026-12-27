import { randomUUIDv7 } from "node:crypto";

import type { Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";

import { lockRow } from "./accounts.ts";
import { endAllSessions } from "./sign-in-sessions.ts";

interface BlockCommand {
  readonly accountId: string;
  /** 10 to 500 characters. Only administrators see it. */
  readonly reason: string;
  /** Null for a block until further notice. */
  readonly endsAt: Date | null;
  /** The identifier of the author in the content management. */
  readonly administratorId: string;
}

/** A refusal has changed nothing, so the caller can still record it in its transaction. */
type BlockResult =
  | { readonly status: "done"; readonly state: "active" }
  | { readonly status: "done"; readonly state: "blocked"; readonly endsAt: Date | null }
  | {
      readonly status: "refused";
      readonly code: "invalid_request" | "not_found" | "not_blocked";
    };

interface AccountSearchResult {
  readonly accountId: string;
  readonly state: "active" | "blocked" | "closed";
  readonly nickname: string | null;
  readonly email: string | null;
  readonly isEmailConfirmed: boolean;
  readonly registeredAt: Date | null;
  readonly block: {
    readonly startsAt: Date;
    readonly endsAt: Date | null;
    readonly reason: string;
  } | null;
}

/** What administrators may do with accounts. Each function works in the transaction of its caller, who checks the permission. */
export interface Blocks {
  /** Keeps a player away from now on. It replaces a block that is in force. */
  blockAccount(tx: Transaction, command: BlockCommand): Promise<BlockResult>;
  unblockAccount(tx: Transaction, command: Omit<BlockCommand, "endsAt">): Promise<BlockResult>;
  /** The accounts with a block in force at this instant. */
  blockedAccounts(tx: Transaction, instant: Date): Promise<string[]>;
  /** Finds one account by a whole value. A deleted one is only found by its identifier. */
  findAccount(
    tx: Transaction,
    search:
      | { readonly nickname: string }
      | { readonly email: string }
      | { readonly accountId: string },
  ): Promise<AccountSearchResult | undefined>;
}

const REASON = { min: 10, max: 500 };

// [impl:player-identity/fr-019#1]
export function createBlocks({
  clock,
  logger,
}: {
  readonly clock: () => Date;
  readonly logger: Logger;
}): Blocks {
  return {
    blockAccount: async (tx, { accountId, reason, endsAt, administratorId }) => {
      if (!isReason(reason)) return { status: "refused", code: "invalid_request" };
      if ((await lockRow(tx, accountId)) === undefined) {
        return { status: "refused", code: "not_found" };
      }
      // After the lock, because the caller may have waited for it.
      const now = clock();
      if (endsAt !== null && endsAt <= now) return { status: "refused", code: "invalid_request" };
      await tx
        .updateTable("platform.account_block")
        .set({ lifted_at: now })
        .where("account_id", "=", accountId)
        .where("lifted_at", "is", null)
        .execute();
      await tx
        .insertInto("platform.account_block")
        .values({
          id: randomUUIDv7(),
          account_id: accountId,
          reason: reason.trim(),
          blocked_by: administratorId,
          starts_at: now,
          ends_at: endsAt,
        })
        .execute();
      await endAllSessions(tx, accountId);
      logger.info("account blocked");
      return { status: "done", state: "blocked", endsAt };
    },
    unblockAccount: async (tx, { accountId, reason, administratorId }) => {
      if (!isReason(reason)) return { status: "refused", code: "invalid_request" };
      await lockRow(tx, accountId);
      const now = clock();
      const lifted = await tx
        .updateTable("platform.account_block")
        .set({ lifted_at: now, lifted_by: administratorId, lift_reason: reason.trim() })
        .where("account_id", "=", accountId)
        .where("lifted_at", "is", null)
        .where((query) => query.or([query("ends_at", "is", null), query("ends_at", ">", now)]))
        .returning("id")
        .executeTakeFirst();
      return lifted === undefined
        ? { status: "refused", code: "not_blocked" }
        : { status: "done", state: "active" };
    },
    blockedAccounts: async (tx, instant) => {
      const rows = await tx
        .selectFrom("platform.account_block")
        .select("account_id")
        .where("lifted_at", "is", null)
        .where("starts_at", "<=", instant)
        .where((query) => query.or([query("ends_at", "is", null), query("ends_at", ">", instant)]))
        .execute();
      return rows.map(({ account_id: accountId }) => accountId);
    },
    findAccount: (tx, search) => findAccount(tx, search, clock()),
  };
}

async function findAccount(
  tx: Transaction,
  search: Parameters<Blocks["findAccount"]>[1],
  now: Date,
): Promise<AccountSearchResult | undefined> {
  const row = await tx
    .selectFrom("platform.account as account")
    .leftJoin("platform.account_block as block", (join) =>
      join
        .onRef("block.account_id", "=", "account.id")
        .on("block.lifted_at", "is", null)
        .on("block.starts_at", "<=", now)
        .on((on) => on.or([on("block.ends_at", "is", null), on("block.ends_at", ">", now)])),
    )
    .select([
      "account.id as accountId",
      "account.nickname",
      "account.email",
      "account.email_confirmed_at as confirmedAt",
      "account.registered_at as registeredAt",
      "account.closed_at as closedAt",
      "block.starts_at as startsAt",
      "block.ends_at as endsAt",
      "block.reason",
    ])
    .where((query) => {
      if ("accountId" in search) return query("account.id", "=", search.accountId);
      return "email" in search
        ? query("account.email_key", "=", search.email.trim().toLowerCase())
        : query("account.nickname_key", "=", search.nickname.toLowerCase());
    })
    .executeTakeFirst();
  if (row === undefined) return undefined;
  const { closedAt, confirmedAt, startsAt, endsAt, reason, ...account } = row;
  const block = startsAt === null || reason === null ? null : { startsAt, endsAt, reason };
  const openState = block === null ? "active" : "blocked";
  return {
    ...account,
    isEmailConfirmed: confirmedAt !== null,
    state: closedAt === null ? openState : "closed",
    block,
  };
}

/** Counted as the table counts, without the spaces around it. */
function isReason(reason: string): boolean {
  const { length } = Array.from(reason.trim());
  return length >= REASON.min && length <= REASON.max;
}

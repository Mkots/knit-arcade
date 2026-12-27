import type { PlatformGameSession, Transaction } from "@knit-arcade/database";
import type { Selectable } from "kysely";

import { Refusal } from "../../refusal.ts";
import type { Dependencies } from "./dependencies.ts";

export const OPEN_STATES = ["charged", "active", "awaiting_continue"] as const;

export type SessionRow = Selectable<PlatformGameSession>;

/** A session whose row is locked until the transaction ends, with the numbers of its bought continues. */
export interface LockedSession extends SessionRow {
  readonly continues: readonly { readonly number: number; readonly state: string }[];
}

export function hasEnded({ state }: Pick<SessionRow, "state">): boolean {
  return state === "settled" || state === "refunded";
}

/** The account of a session never changes, so it can be read before anything is locked. */
async function findAccountId(tx: Transaction, id: string): Promise<string | undefined> {
  const row = await tx
    .selectFrom("platform.game_session")
    .select("account_id")
    .where("id", "=", id)
    .executeTakeFirst();
  return row?.account_id;
}

/** The account has to be locked before, unless the transaction only changes this row and its continues. */
export async function lockSession(tx: Transaction, id: string): Promise<LockedSession | undefined> {
  const row = await tx
    .selectFrom("platform.game_session")
    .selectAll()
    .where("id", "=", id)
    .forUpdate()
    .executeTakeFirst();
  if (row === undefined) return undefined;
  // Read after the lock, so that a purchase that this transaction waited for is seen.
  const continues = await tx
    .selectFrom("platform.game_session_continue")
    .select(["number", "state"])
    .where("session_id", "=", id)
    .orderBy("number")
    .execute();
  return { ...row, continues };
}

/** Moves beads between a player and the games, with an operation key that exists only once. */
export function describePosting(
  { id, account_id: accountId, game_id: gameId }: SessionRow,
  operation: "stake" | "payout" | "refund" | "continue-refund" | "continue:1" | "continue:2",
  /** What the player gets, or loses if it is negative. */
  amount: number,
) {
  const kinds = {
    stake: "session_stake",
    payout: "session_payout",
    refund: "session_refund",
    "continue-refund": "continue_refund",
    "continue:1": "session_continue",
    "continue:2": "session_continue",
  } as const;
  return {
    key: `session:${id}:${operation}`,
    kind: kinds[operation],
    reference: { type: "game_session", id, gameId },
    postings: [
      { side: "player", accountId, currency: "beads", amount },
      { side: "games", currency: "beads", amount: -amount },
    ],
  } as const;
}

/** What a player asks for about one of their sessions, with the key of the browser. */
export interface OwnedOperation {
  readonly accountId: string;
  readonly id: string;
  readonly key: string;
}

/** Locks a session together with its player, in the order of all transactions that may end it. A block of the player does not matter. */
export async function lockWithAccount(
  tx: Transaction,
  accounts: Pick<Dependencies["accounts"], "lockAccount">,
  id: string,
): Promise<LockedSession | undefined> {
  const accountId = await findAccountId(tx, id);
  if (accountId === undefined) return undefined;
  await accounts.lockAccount(tx, accountId);
  return lockSession(tx, id);
}

/** Locks a session of this player. One of somebody else is answered like one that does not exist. */
export async function lockOwnSession(
  tx: Transaction,
  { accountId, id }: Pick<OwnedOperation, "accountId" | "id">,
): Promise<LockedSession> {
  if ((await findAccountId(tx, id)) !== accountId) throw refuseUnknown();
  const session = await lockSession(tx, id);
  if (session === undefined) throw refuseUnknown();
  return session;
}

export function refuseUnknown(): Refusal {
  return new Refusal(404, "not_found", "The session does not exist");
}

export function refuseClosed(): Refusal {
  return new Refusal(409, "session_closed", "The session has already ended");
}

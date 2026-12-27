import { randomUUIDv7 } from "node:crypto";

import type { Database, Transaction } from "@knit-arcade/database";

const MINUTE_MS = 60_000;
const BATCH = 10;
/** Longer than an attempt can take, so nobody else takes the message meanwhile. */
const LEASE_MS = 60_000;

/** After this many minutes, the link in a message would help nobody any more. */
const GIVE_UP_MINUTES = {
  confirm: 24 * 60,
  reset: 60,
  change: 24 * 60,
  change_notice: 24 * 60,
} as const;

export type EmailKind = keyof typeof GIVE_UP_MINUTES;

interface NewEmail {
  readonly kind: EmailKind;
  /** Missing for a reset, so that the row says nothing about whether there is an account. */
  readonly accountId?: string;
  readonly recipient: string;
  readonly changeId?: string;
  readonly now: Date;
}

export interface QueuedEmail {
  readonly id: string;
  readonly kind: EmailKind;
  readonly accountId: string | null;
  readonly recipient: string;
  readonly changeId: string | null;
  readonly attempts: number;
  readonly giveUpAt: Date;
}

/** Records an email in the transaction of its cause. */
export async function queueEmail(tx: Transaction, email: NewEmail): Promise<void> {
  const { kind, accountId = null, recipient, changeId = null, now } = email;
  await tx
    .insertInto("platform.email_message")
    .values({
      id: randomUUIDv7(),
      account_id: accountId,
      kind,
      recipient,
      change_id: changeId,
      created_at: now,
      give_up_at: new Date(now.getTime() + GIVE_UP_MINUTES[kind] * MINUTE_MS),
      next_attempt_at: now,
      attempts: 0,
      state: "waiting",
    })
    .execute();
}

/** Takes messages that are due, so that no other process sends them for the time of the lease. */
export async function takeEmails(database: Database, now: Date): Promise<QueuedEmail[]> {
  const due = database
    .selectFrom("platform.email_message")
    .select("id")
    .where("state", "=", "waiting")
    .where("next_attempt_at", "<=", now)
    .where("give_up_at", ">", now)
    .orderBy("next_attempt_at")
    .limit(BATCH)
    .forUpdate()
    .skipLocked();
  const rows = await database
    .updateTable("platform.email_message")
    .set((query) => ({
      attempts: query("attempts", "+", 1),
      next_attempt_at: new Date(now.getTime() + LEASE_MS),
    }))
    .where("id", "in", due)
    .returningAll()
    .execute();
  return rows.flatMap(({ kind, recipient, ...row }) =>
    isEmailKind(kind) && recipient !== null
      ? [
          {
            id: row.id,
            kind,
            accountId: row.account_id,
            recipient,
            changeId: row.change_id,
            attempts: row.attempts,
            giveUpAt: row.give_up_at,
          },
        ]
      : [],
  );
}

/** Tells whether a message is still wanted. A deletion or a new password may have removed it since it was taken. */
export async function isWaiting(tx: Transaction, id: string): Promise<boolean> {
  const row = await tx
    .selectFrom("platform.email_message")
    .select("id")
    .where("id", "=", id)
    .where("state", "=", "waiting")
    .executeTakeFirst();
  return row !== undefined;
}

export async function removeEmail(database: Database, id: string): Promise<void> {
  await database.deleteFrom("platform.email_message").where("id", "=", id).execute();
}

/** Lets a message wait after a failure. At the instant of giving up, it is looked at once more. */
export async function postponeEmail(
  database: Database,
  { id, attempts, giveUpAt }: QueuedEmail,
  now: Date,
): Promise<void> {
  const next = Math.min(now.getTime() + findDelay(attempts), giveUpAt.getTime());
  await database
    .updateTable("platform.email_message")
    .set({ next_attempt_at: new Date(next) })
    .where("id", "=", id)
    .where("state", "=", "waiting")
    .execute();
}

/** Gives up what is useless by now. The rows stay without their recipient, so that an operator can see them. */
export async function giveUpEmails(
  database: Database,
  now: Date,
): Promise<{ id: string; kind: string }[]> {
  return database
    .updateTable("platform.email_message")
    .set({ state: "given_up", recipient: null })
    .where("state", "=", "waiting")
    .where("give_up_at", "<=", now)
    .returning(["id", "kind"])
    .execute();
}

/** After 1, 2, 4, 8, 16 and then every 30 seconds, with up to 20 % more. */
function findDelay(attempts: number): number {
  const seconds = Math.min(2 ** (attempts - 1), 30);
  return seconds * 1000 * (1 + Math.random() * 0.2);
}

function isEmailKind(kind: string): kind is EmailKind {
  return Object.hasOwn(GIVE_UP_MINUTES, kind);
}

import { createHash } from "node:crypto";

import type { Database, Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import type { Player } from "../../environment.ts";
import { isBlocked } from "./accounts.ts";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MAX_IDLE_MS = 30 * DAY_MS;
const MAX_AGE_MS = 90 * DAY_MS;
const TOKEN_BYTES = 32;

/** A secret of 256 random bits, for a sign-in session or a link. Only its hash is stored. */
export function createToken(random: (size: number) => Buffer): string {
  return random(TOKEN_BYTES).toString("base64url");
}

/** A plain hash is enough, because nobody can guess the input. */
export function hashToken(token: string): Buffer {
  return createHash("sha256").update(token).digest();
}

interface NewSession {
  readonly accountId: string;
  readonly now: Date;
  readonly random: (size: number) => Buffer;
  /** The session that the browser had until now. The new one takes its place. */
  readonly replaced: Player | undefined;
}

/** Starts a sign-in session and returns its proof, which exists nowhere else. */
// [impl:player-identity/fr-007#1]
export async function startSession(
  tx: Transaction,
  { accountId, now, random, replaced }: NewSession,
): Promise<string> {
  if (replaced !== undefined) await endSession(tx, replaced.tokenHash);
  const token = createToken(random);
  await tx
    .insertInto("platform.sign_in_session")
    .values({
      token_hash: hashToken(token),
      account_id: accountId,
      started_at: now,
      last_used_at: now,
    })
    .execute();
  return token;
}

/** Finds the player of a proof and records the use. One that is expired, ended or unknown belongs to nobody. */
export async function readSession(
  database: Database,
  token: string,
  now: Date,
): Promise<Player | undefined> {
  const before = (milliseconds: number): Date => new Date(now.getTime() - milliseconds);
  const tokenHash = hashToken(token);
  const session = await database
    .selectFrom("platform.sign_in_session as session")
    .innerJoin("platform.account as account", "account.id", "session.account_id")
    .select(["session.account_id", "session.last_used_at"])
    .where("session.token_hash", "=", tokenHash)
    .where("session.last_used_at", ">", before(MAX_IDLE_MS))
    .where("session.started_at", ">", before(MAX_AGE_MS))
    .where("account.closed_at", "is", null)
    .where(sql<boolean>`not ${isBlocked(sql.ref("account.id"), now)}`)
    .executeTakeFirst();
  if (session === undefined) return undefined;

  // Many requests of one page write nothing.
  const isRecorded = session.last_used_at > before(HOUR_MS);
  if (!isRecorded) {
    await database
      .updateTable("platform.sign_in_session")
      .set({ last_used_at: now })
      .where("token_hash", "=", tokenHash)
      .where("last_used_at", "<", now)
      .execute();
  }
  return { accountId: session.account_id, tokenHash };
}

export async function endSession(database: Database, tokenHash: Buffer): Promise<void> {
  await database
    .deleteFrom("platform.sign_in_session")
    .where("token_hash", "=", tokenHash)
    .execute();
}

export async function endAllSessions(tx: Transaction, accountId: string): Promise<void> {
  await tx.deleteFrom("platform.sign_in_session").where("account_id", "=", accountId).execute();
}

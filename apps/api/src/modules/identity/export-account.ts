import type { Transaction } from "@knit-arcade/database";

import type { Player } from "../../environment.ts";
import { unavailable } from "../../refusal.ts";
import { signInRequired } from "./accounts.ts";
import type { Dependencies } from "./dependencies.ts";
import type { AccountParticipant } from "./participants.ts";

const FORMAT = 1;

interface ExportFile {
  readonly name: string;
  readonly content: string;
}

/** Collects what all modules know about a player, as of one moment. Without the data of one of them, there is no file. */
// [impl:player-identity/fr-016#1]
export async function exportAccount(
  { database, clock, limits, participants, logger, reportError }: Dependencies,
  { accountId }: Player,
): Promise<ExportFile> {
  const attempt = await limits.attempt(["exportAccount", accountId]);
  try {
    const createdAt = clock().toISOString();
    const modules = await database
      .transaction()
      .setIsolationLevel("repeatable read")
      .setAccessMode("read only")
      .execute(async (tx) => {
        const parts: Record<string, unknown> = { account: await describeAccount(tx, accountId) };
        for (const participant of participants) {
          if (!("exportAccount" in participant)) continue;
          // They share the connection of the transaction.
          // oxlint-disable-next-line eslint/no-await-in-loop
          parts[participant.name] = await ask(participant, tx, accountId).catch(
            (error: unknown) => {
              logger.error({ module: participant.name, err: error }, "export incomplete");
              reportError(error, participant.name);
              throw unavailable();
            },
          );
        }
        return parts;
      });
    return {
      name: `knit-arcade-${createdAt.slice(0, 10)}.json`,
      content: `${JSON.stringify({ format: FORMAT, createdAt, modules }, null, 2)}\n`,
    };
  } catch (error) {
    await attempt.giveBack();
    throw error;
  }
}

/** A value that JSON cannot hold would be a gap that nobody notices. */
async function ask(
  participant: AccountParticipant,
  tx: Transaction,
  accountId: string,
): Promise<unknown> {
  const data = await participant.exportAccount?.(tx, accountId);
  if (JSON.stringify(data) === undefined)
    throw new Error(`The module ${participant.name} delivered no data`);
  return data;
}

/** The part of this module. It leaves out the password, proofs, links, and who blocked the account for which reason. */
async function describeAccount(tx: Transaction, accountId: string): Promise<unknown> {
  const account = await tx
    .selectFrom("platform.account")
    .select(["email", "email_key", "email_confirmed_at", "nickname", "registered_at"])
    .where("id", "=", accountId)
    .where("closed_at", "is", null)
    .executeTakeFirst();
  if (account === undefined) throw signInRequired();
  const change = await tx
    .selectFrom("platform.email_change")
    .select(["email", "requested_at as requestedAt"])
    .where("account_id", "=", accountId)
    .executeTakeFirst();
  const emails = await tx
    .selectFrom("platform.email_message")
    .select(["kind", "state", "created_at as createdAt"])
    .where((query) =>
      query.or([
        query("account_id", "=", accountId),
        query(query.fn<string | null>("lower", ["recipient"]), "=", account.email_key),
      ]),
    )
    .orderBy("created_at")
    .execute();
  const signInSessions = await tx
    .selectFrom("platform.sign_in_session")
    .select(["started_at as startedAt", "last_used_at as lastUsedAt"])
    .where("account_id", "=", accountId)
    .orderBy("started_at")
    .execute();
  const blocks = await tx
    .selectFrom("platform.account_block")
    .select((query) => [
      "starts_at as from",
      // A block that was lifted or replaced ended earlier than planned.
      query.fn<Date | null>("least", ["ends_at", "lifted_at"]).as("until"),
    ])
    .where("account_id", "=", accountId)
    .orderBy("starts_at")
    .execute();
  return {
    email: account.email,
    emailConfirmedAt: account.email_confirmed_at,
    pendingEmail: change ?? null,
    nickname: account.nickname,
    registeredAt: account.registered_at,
    signInSessions,
    blocks,
    emails,
  };
}

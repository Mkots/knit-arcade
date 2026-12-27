import { createHash } from "node:crypto";

import type { AuditAction, JsonValue } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import { sql } from "kysely";
import { z } from "zod";

import { type Actor, writeAuditEntry } from "./audit.ts";
import type { AdminOperations } from "./operations.ts";

/** What happened to a command: the body of a 200, or the refusal of the owner. */
export type CommandResult =
  | { readonly status: "done"; readonly answer: Readonly<Record<string, JsonValue>> }
  | CommandRefusal;

interface CommandRefusal {
  readonly status: "refused";
  readonly httpStatus: 400 | 404 | 409;
  readonly code: string;
  readonly message: string;
  readonly details?: Readonly<Record<string, JsonValue>>;
}

export interface Command {
  /** Chosen by the CMS when the dialog opens, and kept for every repetition. */
  readonly key: string;
  /** Method, path and body, which have to be the same in a repetition. */
  readonly request: readonly [method: string, path: string, body: string];
  readonly actor: Actor;
  readonly action: AuditAction;
  readonly target: { readonly type: string; readonly id: string };
  readonly reason: string;
  /** What the audit says about the command besides its reason. */
  readonly details: Readonly<Record<string, JsonValue>>;
  /** Calls the owner of the data. */
  readonly run: (tx: Transaction) => Promise<CommandResult>;
}

interface Dependencies {
  readonly database: Database;
  readonly clock: () => Date;
  readonly operations: Pick<AdminOperations, "lockAccount">;
}

export interface CommandAnswer {
  readonly result: CommandResult;
  readonly isRepeated: boolean;
}

const resultSchema: z.ZodType<CommandResult> = z.union([
  z.strictObject({ status: z.literal("done"), answer: z.record(z.string(), z.json()) }),
  z
    .strictObject({
      status: z.literal("refused"),
      httpStatus: z.literal([400, 404, 409]),
      code: z.string(),
      message: z.string(),
      details: z.record(z.string(), z.json()).optional(),
    })
    .transform(({ details, ...rest }) => (details === undefined ? rest : { ...rest, details })),
]);

const CONFLICT: CommandRefusal = {
  status: "refused",
  httpStatus: 409,
  code: "idempotency_conflict",
  message: "This key belongs to another command",
};

/**
 * Carries out a command once, however often it arrives. Its key, its effect and its entry in the audit are one transaction, so an
 * error leaves nothing behind, and the repetition starts anew.
 */
// [impl:content-management/fr-020#1]
export async function runCommand(
  { database, clock, operations }: Dependencies,
  command: Command,
): Promise<CommandAnswer> {
  const { key, actor, action, target, reason, details, run } = command;
  const requestHash = createHash("sha256").update(JSON.stringify(command.request)).digest();
  return database.transaction().execute(async (tx) => {
    const isFirst = await claimKey(tx, { key, actor, requestHash, at: clock() });
    if (!isFirst) {
      const earlier = await readEarlier(tx, key);
      if (
        earlier.administratorId === actor.administratorId &&
        requestHash.equals(earlier.requestHash)
      ) {
        return { result: earlier.result, isRepeated: true };
      }
    }

    // Before the owner takes a lock. A deletion of the account comes either before this command, or after its entry.
    const isPlayerGone =
      target.type === "player" && (await operations.lockAccount(tx, target.id)) === "closed";
    const result = isFirst ? await runOwner(tx, run) : CONFLICT;
    const at = clock();
    if (isFirst) await storeResult(tx, key, result);
    await writeAuditEntry(tx, {
      at,
      actor,
      action,
      target,
      reason,
      isReasonErased: isPlayerGone,
      result: result.status === "done" ? "done" : result.code,
      details,
    });
    return { result, isRepeated: false };
  });
}

/** A refusal must have changed nothing, whatever the owner did before it. */
async function runOwner(tx: Transaction, run: Command["run"]): Promise<CommandResult> {
  await sql`savepoint owner`.execute(tx);
  const result = await run(tx);
  if (result.status === "refused") await sql`rollback to savepoint owner`.execute(tx);
  return result;
}

/** Waits for another request with the same key. False if that one was carried out. */
async function claimKey(
  tx: Transaction,
  {
    key,
    actor,
    requestHash,
    at,
  }: {
    readonly key: string;
    readonly actor: Actor;
    readonly requestHash: Buffer;
    readonly at: Date;
  },
): Promise<boolean> {
  const claimed = await tx
    .insertInto("platform.admin_command")
    .values({
      key,
      administrator_id: actor.administratorId,
      request_hash: requestHash,
      // Replaced before the end of this transaction, so nobody ever sees it.
      status: 0,
      response: "{}",
      created_at: at,
    })
    .onConflict((conflict) => conflict.column("key").doNothing())
    .returning("key")
    .executeTakeFirst();
  return claimed !== undefined;
}

async function readEarlier(tx: Transaction, key: string) {
  const row = await tx
    .selectFrom("platform.admin_command")
    .select(["administrator_id", "request_hash", "response"])
    .where("key", "=", key)
    .executeTakeFirstOrThrow();
  return {
    administratorId: row.administrator_id,
    requestHash: row.request_hash,
    result: resultSchema.parse(row.response),
  };
}

async function storeResult(tx: Transaction, key: string, result: CommandResult): Promise<void> {
  await tx
    .updateTable("platform.admin_command")
    .set({
      status: result.status === "done" ? 200 : result.httpStatus,
      response: JSON.stringify(result),
    })
    .where("key", "=", key)
    .execute();
}

import { randomUUIDv7 } from "node:crypto";

import {
  type AuditAction,
  auditActionSchema,
  type AuditPage,
  type JsonValue,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";
import { z } from "zod";

import type { Days } from "./operations.ts";

/** The administrator who acts, as the proof names them. */
export interface Actor {
  readonly administratorId: string;
  readonly name: string;
}

interface AuditEntry {
  readonly at: Date;
  readonly actor: Actor;
  readonly action: AuditAction;
  readonly target: { readonly type: string; readonly id: string | null };
  readonly reason?: string;
  /** For a player who deleted the account before. The entry then has no reason from the start. */
  readonly isReasonErased?: boolean;
  /** `done` or the code of the refusal. */
  readonly result: string;
  /** Never an email address, a link or a proof. */
  readonly details: Readonly<Record<string, JsonValue>>;
}

/** Writes an entry in the transaction of its effect, so that neither exists without the other. */
export async function writeAuditEntry(tx: Transaction, entry: AuditEntry): Promise<void> {
  const { at, isReasonErased = false } = entry;
  await tx
    .insertInto("platform.admin_audit_entry")
    .values({
      id: randomUUIDv7(),
      at,
      administrator_id: entry.actor.administratorId,
      administrator_name: entry.actor.name,
      action: entry.action,
      target_type: entry.target.type,
      target_id: entry.target.id,
      reason: isReasonErased ? null : (entry.reason ?? null),
      reason_erased_at: isReasonErased ? at : null,
      result: entry.result,
      details: JSON.stringify(entry.details),
    })
    .execute();
}

interface AuditSearch extends Days {
  readonly administratorId?: string | undefined;
  readonly action?: AuditAction | undefined;
  readonly targetId?: string | undefined;
  readonly after?: AuditPosition | undefined;
}

/** The last entry of a page. */
export const auditPositionSchema = z.strictObject({ at: z.iso.datetime(), id: z.uuid() });
type AuditPosition = z.infer<typeof auditPositionSchema>;

const PAGE_SIZE = 50;
const detailsSchema = z.record(z.string(), z.json());

/** Up to 50 entries that match everything, the newest first. */
export async function readAudit(
  tx: Transaction,
  { administratorId, action, targetId, from, to, after }: AuditSearch,
): Promise<{ readonly entries: AuditPage["entries"]; readonly next: AuditPosition | null }> {
  let search = tx
    .selectFrom("platform.admin_audit_entry")
    .selectAll()
    .orderBy("at", "desc")
    .orderBy("id", "desc")
    .limit(PAGE_SIZE + 1);
  if (administratorId !== undefined) {
    search = search.where("administrator_id", "=", administratorId);
  }
  if (action !== undefined) search = search.where("action", "=", action);
  if (targetId !== undefined) search = search.where("target_id", "=", targetId);
  if (from !== undefined) search = search.where("at", ">=", startOfDay(from));
  if (to !== undefined) search = search.where("at", "<", startOfDay(to, 1));
  if (after !== undefined) {
    search = search.where(sql<boolean>`(at, id) < (${after.at}::timestamptz, ${after.id}::uuid)`);
  }
  const rows = await search.execute();
  const entries = rows.slice(0, PAGE_SIZE).map((row) => ({
    id: row.id,
    at: row.at.toISOString(),
    administrator: { id: row.administrator_id, name: row.administrator_name },
    action: auditActionSchema.parse(row.action),
    target: { type: row.target_type, id: row.target_id },
    reason: row.reason,
    reasonErased: row.reason_erased_at === null ? undefined : (true as const),
    result: row.result,
    details: detailsSchema.parse(row.details),
  }));
  const last = rows.length > PAGE_SIZE ? entries.at(-1) : undefined;
  return { entries, next: last === undefined ? null : { at: last.at, id: last.id } };
}

/** The first instant of a day in UTC, or of the day after it. */
function startOfDay(day: string, daysLater = 0): Date {
  const start = new Date(`${day}T00:00:00.000Z`);
  start.setUTCDate(start.getUTCDate() + daysLater);
  return start;
}

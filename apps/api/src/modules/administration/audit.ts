import { randomUUIDv7 } from "node:crypto";

import type { AuditAction, JsonValue } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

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
  /** `done` or the code of the refusal. */
  readonly result: string;
  /** Never an email address, a link or a proof. */
  readonly details: Readonly<Record<string, JsonValue>>;
}

/** Writes an entry in the transaction of its effect, so that neither exists without the other. */
export async function writeAuditEntry(tx: Transaction, entry: AuditEntry): Promise<void> {
  await tx
    .insertInto("platform.admin_audit_entry")
    .values({
      id: randomUUIDv7(),
      at: entry.at,
      administrator_id: entry.actor.administratorId,
      administrator_name: entry.actor.name,
      action: entry.action,
      target_type: entry.target.type,
      target_id: entry.target.id,
      reason: entry.reason ?? null,
      result: entry.result,
      details: JSON.stringify(entry.details),
    })
    .execute();
}

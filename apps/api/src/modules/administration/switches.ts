import { type ArcadePart, arcadePartSchema, type PartState } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { Refusal } from "../../refusal.ts";
import type { Actor } from "./audit.ts";

/**
 * Refuses the start of something new while an administrator has switched its part off. It reads in the transaction of the caller and
 * keeps no copy, so a switch counts from its commit on. What began before never asks.
 */
// [impl:content-management/fr-018#1]
export async function requirePartOpen(tx: Transaction, part: ArcadePart): Promise<void> {
  const row = await readSwitch(tx, part);
  if (row?.open !== false) return;
  throw new Refusal(503, "part_closed", "This part of the arcade is switched off");
}

/** Every part with its state. One that nobody ever switched is on. */
export async function readSwitches(tx: Transaction): Promise<PartState[]> {
  const rows = await tx.selectFrom("platform.part_switch").selectAll().execute();
  return arcadePartSchema.options.map((part) =>
    describe(
      part,
      rows.find((row) => row.part === part),
    ),
  );
}

interface Change {
  readonly part: ArcadePart;
  readonly open: boolean;
  readonly reason: string;
  readonly actor: Actor;
  readonly at: Date;
}

/** Switches a part. The state that it has already stays as it is, with the time and the reason of its change. */
export async function changeSwitch(
  tx: Transaction,
  { part, open, reason, actor, at }: Change,
): Promise<PartState> {
  const values = { open, changed_at: at, administrator_id: actor.administratorId, reason };
  if (open && (await readSwitch(tx, part)) === undefined) return describe(part, undefined);
  await tx
    .insertInto("platform.part_switch")
    .values({ part, ...values })
    .onConflict((conflict) =>
      conflict.column("part").doUpdateSet(values).where("platform.part_switch.open", "!=", open),
    )
    .execute();
  return describe(part, await readSwitch(tx, part));
}

interface SwitchRow {
  readonly open: boolean;
  readonly changed_at: Date;
  readonly reason: string;
}

async function readSwitch(tx: Transaction, part: ArcadePart): Promise<SwitchRow | undefined> {
  return tx
    .selectFrom("platform.part_switch")
    .select(["open", "changed_at", "reason"])
    .where("part", "=", part)
    .executeTakeFirst();
}

function describe(part: ArcadePart, row: SwitchRow | undefined): PartState {
  if (row === undefined) return { part, open: true, changedAt: null, reason: null };
  const { open, changed_at: changedAt, reason } = row;
  return { part, open, changedAt: changedAt.toISOString(), reason };
}

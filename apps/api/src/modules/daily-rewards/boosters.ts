import { randomUUIDv7 } from "node:crypto";

import { type BoosterKind, boosterKindSchema } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";

import { BOOSTER_PERMILLE, type Interval, nextBooster, PLAIN_PERMILLE } from "./rules.ts";

export interface Booster extends Interval {
  readonly kind: BoosterKind;
}

interface NewBoosters {
  readonly accountId: string;
  readonly grantId: string;
  readonly kinds: readonly BoosterKind[];
  readonly now: Date;
}

/** Adds each booster after the last one of its kind. The caller holds the lock of the account, so nobody else adds one meanwhile. */
// [impl:daily-rewards/fr-013#1]
export async function appendBoosters(
  tx: Transaction,
  { accountId, grantId, kinds, now }: NewBoosters,
): Promise<Booster[]> {
  if (kinds.length === 0) return [];
  const ends = await readLastEnds(tx, accountId);
  const boosters = kinds.map((kind) => {
    const booster = { kind, ...nextBooster(ends.get(kind), now) };
    ends.set(kind, booster.endsAt);
    return booster;
  });
  await tx
    .insertInto("platform.booster")
    .values(
      boosters.map(({ kind, startsAt, endsAt }) => ({
        id: randomUUIDv7(),
        account_id: accountId,
        kind,
        starts_at: startsAt,
        ends_at: endsAt,
        grant_id: grantId,
      })),
    )
    .execute();
  return boosters;
}

/** When the last booster of each kind ends or ended. One that waits follows an active one, so a later end means that the kind is active. */
export async function readLastEnds(
  tx: Database,
  accountId: string,
): Promise<Map<BoosterKind, Date>> {
  const rows = await tx
    .selectFrom("platform.booster")
    .select(["kind", ({ fn }) => fn.max("ends_at").as("end")])
    .where("account_id", "=", accountId)
    .groupBy("kind")
    .execute();
  return new Map(rows.map(({ kind, end }) => [boosterKindSchema.parse(kind), end]));
}

/** The boosters of a grant, in the order in which the bundle names their kinds. */
export async function readBoostersOf(
  tx: Database,
  grantId: string,
  kinds: readonly BoosterKind[],
): Promise<Booster[]> {
  if (kinds.length === 0) return [];
  const rows = await tx
    .selectFrom("platform.booster")
    .select(["kind", "starts_at", "ends_at"])
    .where("grant_id", "=", grantId)
    .orderBy("starts_at")
    .execute();
  const byKind = Map.groupBy(rows, ({ kind }) => kind);
  return kinds.map((kind) => {
    const row = byKind.get(kind)?.shift();
    if (row === undefined) throw new Error("A booster of a grant is missing");
    return { kind, startsAt: row.starts_at, endsAt: row.ends_at };
  });
}

/**
 * The factor of a kind in permille at an instant, which may be in the past. The answer is final if the caller holds the lock of the account
 * and the instant is not in the future.
 */
// [impl:daily-rewards/fr-015#1]
export async function effectiveBooster(
  tx: Database,
  accountId: string,
  kind: BoosterKind,
  instant: Date,
): Promise<number> {
  const row = await tx
    .selectFrom("platform.booster")
    .select("id")
    .where("account_id", "=", accountId)
    .where("kind", "=", kind)
    .where("starts_at", "<=", instant)
    .where("ends_at", ">", instant)
    .executeTakeFirst();
  return row === undefined ? PLAIN_PERMILLE : BOOSTER_PERMILLE;
}

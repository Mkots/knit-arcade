import { randomUUIDv7 } from "node:crypto";

import { boosterKindSchema } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { z } from "zod";

import type { GrantOutcome } from "../shop/index.ts";
import { appendBoosters, type Booster, readBoostersOf } from "./boosters.ts";
import type { DailyRewardsOptions } from "./dependencies.ts";
import { type Bundle, dayOfKey, findForbiddenContent, type RewardSource } from "./rules.ts";

type GrantDependencies = Pick<
  DailyRewardsOptions,
  "clock" | "logger" | "lockAccount" | "lockWallets" | "post" | "grantItem"
>;

export interface BundleGrant {
  readonly accountId: string;
  readonly source: RewardSource;
  /** Names the cause within the account and the source. Each one grants once. */
  readonly sourceKey: string;
  readonly bundle: Bundle;
  /** The instant of the cause. It does not decide when a booster starts. */
  readonly occurredAt: Date;
}

export interface GrantedBundle {
  readonly status: "granted";
  readonly grantId: string;
  /** The key was used before with the same content, and nothing changed now. */
  readonly repeated: boolean;
  readonly beads: number;
  readonly stitches: number;
  readonly boosters: readonly Booster[];
  readonly items: readonly GrantedItem[];
}

export type BundleResult = GrantedBundle | { readonly status: "nothing_granted" };

type GrantedItem = GrantOutcome & { readonly itemId: string };

const itemsSchema = z.array(
  z.object({
    itemId: z.string(),
    outcome: z.enum(["granted", "compensated"]),
    stitches: z.int(),
  }),
);

/**
 * Gives a player everything in a bundle, once for each source key, as a part of the transaction of its caller. An error is a defect of the
 * caller, who undoes the whole transaction. A caller that locks a wallet before has to lock the account first.
 */
// [impl:daily-rewards/fr-012#1]
export async function grantBundle(
  tx: Transaction,
  dependencies: GrantDependencies,
  grant: BundleGrant,
): Promise<BundleResult> {
  const { clock, logger, lockAccount, lockWallets } = dependencies;
  const { accountId, source, sourceKey, bundle, occurredAt } = grant;
  if ((await lockAccount(tx, accountId)) === "closed") return { status: "nothing_granted" };
  await lockWallets(tx, [accountId]);
  // Read after the lock, so a booster never starts before a charge that was committed earlier.
  const now = clock();

  const earlier = await findGrant(tx, grant);
  if (earlier !== undefined) return earlier;
  const reason = findForbiddenContent(source, bundle);
  if (reason !== undefined) {
    logger.error({ source, sourceKey, reason }, "bundle refused");
    throw new Error(`The content of the bundle is not allowed: ${reason}`);
  }

  const grantId = randomUUIDv7();
  await postAmounts(tx, dependencies, { ...grant, grantId });
  const items = await grantItems(tx, dependencies, grant);
  await tx
    .insertInto("platform.reward_grant")
    .values({
      id: grantId,
      account_id: accountId,
      source,
      source_key: sourceKey,
      beads: bundle.beads,
      stitches: bundle.stitches,
      boosters: [...bundle.boosters],
      items: JSON.stringify(items),
      occurred_at: occurredAt,
      granted_at: now,
    })
    .execute();
  const boosters = await appendBoosters(tx, { accountId, grantId, kinds: bundle.boosters, now });
  const { beads, stitches } = bundle;
  logger.info(
    { source, sourceKey, beads, stitches, boosters: boosters.length, items: items.length },
    "bundle granted",
  );
  return { status: "granted", grantId, repeated: false, beads, stitches, boosters, items };
}

/** The first result of a key, whatever happened since then. */
async function findGrant(
  tx: Transaction,
  { accountId, source, sourceKey, bundle }: BundleGrant,
): Promise<GrantedBundle | undefined> {
  const row = await tx
    .selectFrom("platform.reward_grant")
    .select(["id", "beads", "stitches", "boosters", "items"])
    .where("account_id", "=", accountId)
    .where("source", "=", source)
    .where("source_key", "=", sourceKey)
    .executeTakeFirst();
  if (row === undefined) return undefined;
  const { id: grantId, beads, stitches } = row;
  const kinds = z.array(boosterKindSchema).parse(row.boosters);
  const items = itemsSchema.parse(row.items);
  const granted = describeContent({
    beads,
    stitches,
    boosters: kinds,
    items: items.map(({ itemId }) => itemId),
  });
  if (granted !== describeContent(bundle)) {
    throw new Error(`${source} ${sourceKey} granted another bundle before`);
  }
  const boosters = await readBoostersOf(tx, grantId, kinds);
  return { status: "granted", grantId, repeated: true, beads, stitches, boosters, items };
}

const describeContent = ({ beads, stitches, boosters, items }: Bundle): string =>
  JSON.stringify([beads, stitches, boosters, items]);

/** The ledger has no entry for an amount of 0. */
async function postAmounts(
  tx: Transaction,
  { post }: GrantDependencies,
  { grantId, accountId, source, sourceKey, bundle }: BundleGrant & { grantId: string },
): Promise<void> {
  const reference =
    source === "calendar"
      ? ({ type: "day", id: dayOfKey(sourceKey) } as const)
      : ({ type: "grant", id: grantId } as const);
  for (const [currency, kind] of [
    ["beads", "level_reward"],
    ["stitches", "reward_bundle"],
  ] as const) {
    const amount = bundle[currency];
    if (amount === 0) continue;
    // One transaction has one connection.
    // oxlint-disable-next-line no-await-in-loop
    await post(tx, {
      key: `bundle:${accountId}:${source}:${sourceKey}:${currency}`,
      kind,
      reference,
      postings: [
        { side: "issuance", currency, amount: -amount },
        { side: "player", accountId, currency, amount },
      ],
    });
  }
}

async function grantItems(
  tx: Transaction,
  { grantItem }: GrantDependencies,
  { accountId, source, sourceKey, bundle }: BundleGrant,
): Promise<GrantedItem[]> {
  const granted: GrantedItem[] = [];
  // Only a level has items, as the check of the content demands.
  if (source !== "level") return granted;
  for (const [position, itemId] of bundle.items.entries()) {
    const grant = { accountId, itemId, source, sourceKey: `${sourceKey}:${position}` };
    // oxlint-disable-next-line no-await-in-loop
    const outcome = await grantItem(tx, grant);
    granted.push({ itemId, ...outcome });
  }
  return granted;
}

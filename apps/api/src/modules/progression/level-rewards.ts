import type { Transaction } from "@knit-arcade/database";

import type { BundleGrant } from "../daily-rewards/index.ts";
import type { ProgressionOptions } from "./dependencies.ts";
import { itemOf, trackOf } from "./level-track.ts";

export const LEVEL_BEADS = 50;

/** What a player got for a level. */
export interface LevelReward {
  readonly level: number;
  /** Nothing for a level without an item and a booster. */
  readonly itemId: string | null;
  readonly isCompensated: boolean;
}

interface ReachedLevels {
  readonly accountId: string;
  readonly seasonId: string;
  /** The level before the award, and the one after it. */
  readonly before: number;
  readonly after: number;
  /** The award that reached the levels. */
  readonly source: string;
  readonly sourceId: string;
  readonly occurredAt: Date;
  readonly now: Date;
}

/** Gives the reward of each level that an award reached, the lowest first. The caller holds the locks of the account and the wallet. */
// [impl:progression/fr-011#1]
export async function grantLevels(
  tx: Transaction,
  { grantBundle }: Pick<ProgressionOptions, "grantBundle">,
  { accountId, seasonId, before, after, source, sourceId, occurredAt, now }: ReachedLevels,
): Promise<LevelReward[]> {
  if (after <= before) return [];
  const track = await trackOf(tx, seasonId);
  const rewards: LevelReward[] = [];
  for (let level = before + 1; level <= after; level += 1) {
    const itemId = itemOf(track, level);
    // One transaction has one connection.
    // oxlint-disable-next-line no-await-in-loop
    const granted = await grantBundle(tx, {
      accountId,
      source: "level",
      sourceKey: `level:${seasonId}:${level}`,
      bundle: bundleOfLevel(itemId),
      occurredAt,
    });
    if (granted.status !== "granted") throw new Error("A level of a closed account was reached");
    const isCompensated = granted.items.some(({ outcome }) => outcome === "compensated");
    rewards.push({ level, itemId: itemId ?? null, isCompensated });
  }
  await tx
    .insertInto("platform.level_reward")
    .values(
      rewards.map(({ level, itemId, isCompensated }) => ({
        account_id: accountId,
        season_id: seasonId,
        level,
        award_source: source,
        award_source_id: sourceId,
        item_id: itemId,
        item_compensated: isCompensated,
        granted_at: now,
      })),
    )
    .execute();
  return rewards;
}

/** Beads for every level, and for one with an item also a booster. */
export function bundleOfLevel(itemId: string | undefined): BundleGrant["bundle"] {
  return {
    // [impl:progression/fr-009#1]
    beads: LEVEL_BEADS,
    stitches: 0,
    // [impl:progression/fr-010#1]
    ...(itemId === undefined ? { boosters: [], items: [] } : { boosters: ["xp"], items: [itemId] }),
  };
}

import { randomUUID } from "node:crypto";

import { publish } from "@knit-arcade/browser/games";
import { changeWallet } from "@knit-arcade/browser/ledger";
import type { AchievementTier } from "@knit-arcade/contracts";

/** Of the first set, which the platform ships with. */
export const WARMING_UP = "00000000-0000-7000-8012-000000000001";
export const REGULAR = "00000000-0000-7000-8012-000000000007";

interface Progress {
  readonly achievementId: string;
  /** Such as `permanent` or `2027-01`. */
  readonly period: string;
  readonly value: number;
  readonly tiers: Partial<Record<AchievementTier, Date>>;
}

/** Stores what a player reached, without the sessions behind it and without the rewards. */
export async function giveProgress(
  email: string,
  { achievementId, period, value, tiers }: Progress,
): Promise<void> {
  await changeWallet(email, async (_wallet, tx, accountId) => {
    const place = { account_id: accountId, achievement_id: achievementId, period_key: period };
    await tx
      .insertInto("platform.achievement_progress")
      .values({ ...place, value })
      .execute();
    const rows = Object.entries(tiers).map(([tier, unlockedAt]) =>
      Object.assign({ tier, unlocked_at: unlockedAt }, place),
    );
    if (rows.length > 0) await tx.insertInto("platform.achievement_tier").values(rows).execute();
  });
}

/** Publishes an achievement of one game for one test, and withdraws it afterwards, because all tests share the platform. */
export async function publishAchievement(title: string, gameId: string) {
  const id = randomUUID();
  const definition = { kind: "achievement", id } as const;
  await publish({
    ...definition,
    version: 1,
    document: {
      title: { en: title },
      description: { en: `The description of ${title}.` },
      picture: null,
      sortOrder: 900,
      metric: "settled_sessions",
      gameId,
      minimumPerformance: null,
      period: { kind: "permanent" },
      thresholds: { bronze: 10, silver: 100, gold: 500 },
    },
  });
  return {
    id,
    [Symbol.asyncDispose]: () => publish({ ...definition, version: 2, document: null }),
  };
}

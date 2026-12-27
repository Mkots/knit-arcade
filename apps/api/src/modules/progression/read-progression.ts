import {
  type LevelOfPlayer,
  type Progression,
  TOP_LEVEL,
  xpSourceSchema,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { unavailable } from "../../refusal.ts";
import { boundsOf, seasonOf } from "../seasons/index.ts";
import { itemsById } from "../shop/index.ts";
import type { LevelTrack } from "./default-track.ts";
import type { ProgressionOptions } from "./dependencies.ts";
import { LEVEL_BEADS } from "./level-rewards.ts";
import { itemOf, trackOf } from "./level-track.ts";
import { levelForXp, xpForLevel } from "./levels.ts";
import { readSeasonXp } from "./season-xp.ts";

interface ProgressQuestion {
  readonly accountId: string;
  readonly locale: string;
  readonly now: Date;
}

/** Where a player stands in the running season, with every reward and every kind of source. */
export async function readProgression(
  tx: Transaction,
  options: Pick<ProgressionOptions, "presentItem">,
  { accountId, locale, now }: ProgressQuestion,
): Promise<Progression> {
  const seasonId = seasonOf(now);
  const xp = await readSeasonXp(tx, accountId, seasonId);
  const level = levelForXp(xp);
  return {
    now: now.toISOString(),
    season: { id: seasonId, endsAt: boundsOf(seasonId).endsAt.toISOString() },
    level,
    xp,
    levelXp: xpForLevel(level),
    nextLevelXp: level === TOP_LEVEL ? null : xpForLevel(level + 1),
    levels: await describeLevels(tx, options, { accountId, seasonId, locale }),
    sources: await sumSources(tx, accountId, seasonId),
  };
}

interface LevelQuestion {
  readonly accountId: string;
  readonly seasonId: string;
  readonly locale: string;
}

async function describeLevels(
  tx: Transaction,
  { presentItem }: Pick<ProgressionOptions, "presentItem">,
  { accountId, seasonId, locale }: LevelQuestion,
): Promise<LevelOfPlayer[]> {
  const track: LevelTrack = await trackOf(tx, seasonId);
  const items = await itemsById(tx, [...track.values()]);
  const rewards = await tx
    .selectFrom("platform.level_reward")
    .select(["level", "item_compensated"])
    .where("account_id", "=", accountId)
    .where("season_id", "=", seasonId)
    .execute();
  const received = new Map(rewards.map((reward) => [reward.level, reward.item_compensated]));

  const describeItem = (level: number): LevelOfPlayer["item"] => {
    const itemId = itemOf(track, level);
    if (itemId === undefined) return null;
    const item = items.get(itemId);
    // The items that come with the platform are added in the background after its first start.
    if (item === undefined) throw unavailable();
    const { name, type, picture } = presentItem(item, locale);
    return { name, type, image: picture, compensated: received.get(level) ?? false };
  };
  return Array.from({ length: TOP_LEVEL - 1 }, (_, index) => {
    const level = index + 2;
    const item = describeItem(level);
    return {
      level,
      xp: xpForLevel(level),
      state: received.has(level) ? "received" : "ahead",
      beads: LEVEL_BEADS,
      booster: item !== null,
      item,
    };
  });
}

/** Every kind of source, also those without XP. */
async function sumSources(
  tx: Transaction,
  accountId: string,
  seasonId: string,
): Promise<Progression["sources"]> {
  const rows = await tx
    .selectFrom("platform.xp_award")
    .select(["source", ({ fn }) => fn.sum<string>("xp").as("xp")])
    .where("account_id", "=", accountId)
    .where("season_id", "=", seasonId)
    .groupBy("source")
    .execute();
  const sums = new Map(rows.map(({ source, xp }) => [source, Number(xp)]));
  return xpSourceSchema.options.map((source) => ({ source, xp: sums.get(source) ?? 0 }));
}

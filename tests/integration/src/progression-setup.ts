import { randomUUID } from "node:crypto";

import { applyShippedDefinitions, publishDefinition } from "@knit-arcade/api/administration";
import {
  type AwardedXp,
  createLevelTrackKind,
  createProgression,
  levelForXp,
  levelTracks,
  type XpCause,
} from "@knit-arcade/api/progression";
import { createSeasonKind, ensureSeasons } from "@knit-arcade/api/seasons";
import { createItemKind, presentItem } from "@knit-arcade/api/shop";
import {
  type JsonValue,
  progressionSchema,
  type SeasonDocument,
  type XpSource,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { createRewards, MEDIA_URL } from "./daily-rewards/setup.ts";
import { type Neighbours, startWallet, type WalletSettings } from "./wallet/fixture.ts";

/** The item that the default track has for a level, by the number of the level. */
export const defaultItem = (level: number): string =>
  `00000000-0000-7000-8015-${String(5 + level / 5).padStart(12, "0")}`;

/** The XP and levels with the real rewards and items behind them. */
export function createModules(neighbours: Neighbours) {
  const { accounts, wallet, outbox } = neighbours;
  const rewards = createRewards(neighbours);
  let isFailing = false;
  const progression = createProgression({
    ...neighbours,
    lockAccount: (tx, accountId) => accounts.lockAccount(tx, accountId),
    lockWallets: wallet.lockWallets,
    publish: outbox.publish,
    grantBundle: async (tx, grant) => {
      const granted = await rewards.grantBundle(tx, grant);
      if (isFailing) throw new Error("The bundle fails after its beads were posted");
      return granted;
    },
    presentItem: (item, locale) =>
      presentItem(item, { mediaUrl: MEDIA_URL, webOrigin: "https://knit-arcade.example" }, locale),
  });
  return {
    progression,
    grantBundle: rewards.grantBundle,
    /** Lets every bundle fail after everything in it was stored. */
    failBundles: (state: boolean): void => {
      isFailing = state;
    },
  };
}

type Changes = Partial<Pick<XpCause, "sourceId" | "baseXp" | "occurredAt">>;

/** What each source gives, unless a test says otherwise. */
const AMOUNTS: Readonly<Record<XpSource, number>> = {
  session: 100,
  active_day: 50,
  quest: 50,
  achievement_tier: 100,
  tournament_participation: 100,
  tournament_place: 1000,
};

/** The XP and levels with real accounts, wallet, shop, rewards and seasons, and a clock that only the test moves. */
export async function startProgression({
  addRoutes = (neighbours) => createModules(neighbours).progression.routes,
}: WalletSettings = {}) {
  const platform = await startWallet({ addRoutes });
  const { database, clock, logger, run } = platform;
  const { progression, grantBundle, failBundles } = createModules(platform);
  for (const consumer of progression.consumers) platform.outbox.subscribe(consumer);
  const kinds = {
    item: createItemKind({ clock, logger }),
    "level-track": createLevelTrackKind({ clock }),
    season: createSeasonKind({ clock, levelTracks }),
  };
  await applyShippedDefinitions({ database, clock, logger }, Object.values(kinds));
  await ensureSeasons(database, clock());

  const awardIn = async (
    tx: Transaction,
    accountId: string,
    source: XpSource,
    change: Changes = {},
  ): Promise<AwardedXp> => {
    const result = await progression.awardXp(tx, {
      accountId,
      source,
      sourceId: randomUUID(),
      baseXp: AMOUNTS[source],
      occurredAt: clock(),
      ...change,
    });
    if (result.status !== "awarded") throw new Error("The account is closed");
    return result;
  };
  /** Publishes the next version of a document, and returns the reasons of a refusal as field and code. */
  const publish = async (
    kind: keyof typeof kinds,
    id: string,
    version: number,
    document: JsonValue,
  ): Promise<string[]> => {
    const result = await publishDefinition(
      { database, clock },
      { kind: kinds[kind], id, version, document, actor: null },
    );
    if (result.status !== "refused") return [result.status];
    return result.reasons.map(({ field, code }) => `${field} ${code}`);
  };

  return {
    ...platform,
    progression,
    grantBundle,
    failBundles,
    moveTo: async (instant: string): Promise<void> => {
      clock.moveTo(new Date(instant));
      await ensureSeasons(database, clock());
    },
    awardIn,
    /** Awards XP in a transaction of its own, by default for a new cause of this moment. */
    award: (accountId: string, source: XpSource, change?: Changes) =>
      run((tx) => awardIn(tx, accountId, source, change)),
    publish,
    publishSeason: (
      seasonId: string,
      levelTrackId: string | null,
      version = 1,
      id = randomUUID(),
    ) =>
      publish("season", id, version, {
        seasonId,
        name: { en: `Season ${seasonId}` },
        description: null,
        theme: "classic",
        levelTrackId,
      } satisfies SeasonDocument),
    /** Everything that awards can change for a player. */
    readPlayer: async (accountId: string) => {
      const seasons = await database
        .selectFrom("platform.season_progress")
        .select(["season_id", "xp"])
        .where("account_id", "=", accountId)
        .execute();
      const rewards = await database
        .selectFrom("platform.level_reward")
        .select(["season_id", "level", "item_compensated"])
        .where("account_id", "=", accountId)
        .orderBy("season_id")
        .orderBy("level")
        .execute();
      const items = await database
        .selectFrom("platform.owned_item")
        .select("item_id")
        .where("account_id", "=", accountId)
        .orderBy("item_id")
        .execute();
      const boosters = await database
        .selectFrom("platform.booster")
        .select("kind")
        .where("account_id", "=", accountId)
        .execute();
      return {
        /** XP and level by season. */
        seasons: Object.fromEntries(
          seasons.map(({ season_id: id, xp }) => [id, { xp, level: levelForXp(xp) }]),
        ),
        /** Such as `2027-01 5 compensated`. */
        rewards: rewards.map(
          ({ season_id: id, level, item_compensated: isCompensated }) =>
            `${id} ${level}${isCompensated ? " compensated" : ""}`,
        ),
        items: items.map(({ item_id: id }) => id),
        boosters: boosters.map(({ kind }) => kind),
        balances: await platform.balances(accountId),
      };
    },
    /** The reports about the XP of a player as name and payload, the oldest first. */
    readEvents: (accountId: string) =>
      database
        .selectFrom("platform.outbox_event")
        .select(["name", "payload", "occurred_at as occurredAt"])
        .where("account_id", "=", accountId)
        .orderBy("position")
        .execute(),
    readProgression: async (player: string) => {
      const { body } = await platform.request("GET", "/v1/progression", { player });
      return progressionSchema.strict().parse(body);
    },
  };
}

export type TestProgression = Awaited<ReturnType<typeof startProgression>>;

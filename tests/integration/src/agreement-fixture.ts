import { randomUUID } from "node:crypto";

import { createAchievementKind, createAchievements } from "@knit-arcade/api/achievements";
import {
  applyShippedDefinitions,
  type DefinitionKind,
  publishDefinition,
} from "@knit-arcade/api/administration";
import { createDailyQuests, createQuestTemplateKind } from "@knit-arcade/api/daily-quests";
import { createExchange } from "@knit-arcade/api/exchange";
import { createLoyalty } from "@knit-arcade/api/loyalty";
import { hasPendingEvents } from "@knit-arcade/api/outbox";
import { createLevelTrackKind, levelOf } from "@knit-arcade/api/progression";
import { type AchievementRule, toDay } from "@knit-arcade/api/rules";
import { ensureSeasons, seasonOf } from "@knit-arcade/api/seasons";
import { createItemKind, createShop, ITEM_PRICES } from "@knit-arcade/api/shop";
import { attempts } from "@knit-arcade/api/tournaments";
import type { AchievementDocument, Stake } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import type { PaidSession } from "@knit-arcade/simulation/account";
import { expect } from "vitest";
import { z } from "zod";

import { createRewards } from "./daily-rewards/setup.ts";
import type { createCatalog } from "./game-sessions/catalog.ts";
import { startSessions } from "./game-sessions/fixture.ts";
import { createModules } from "./progression-setup.ts";
import { finalize } from "./season-fixture.ts";
import { describeItem, MEDIA_URL, WEB_ORIGIN } from "./shop-support.ts";
import type { Neighbours } from "./wallet/fixture.ts";

const LONG_AFTER = new Date("2100-01-01T00:00:00.000Z");

type Catalog = ReturnType<typeof createCatalog>["catalog"];

/** An avatar for the shop. The first items come from levels. */
const AVATAR = randomUUID();

/** Every module that gives or takes value, connected as in the platform. */
function connect(parts: Neighbours, catalog: Catalog) {
  const { accounts, wallet, outbox } = parts;
  const common = {
    ...parts,
    mediaUrl: MEDIA_URL,
    webOrigin: WEB_ORIGIN,
    requirePartOpen: () => Promise.resolve(),
    lockWallets: wallet.lockWallets,
    balances: wallet.balances,
    post: wallet.post,
    lockAccount: (tx: Transaction, accountId: string) => accounts.lockAccount(tx, accountId),
    requireActiveAccount: (tx: Transaction, accountId: string) =>
      accounts.requireActiveAccount(tx, accountId),
    publishedGames: (tx: Database) => catalog.publishedGames(tx),
    gameTitles: catalog.gameTitles,
  };
  const { progression, grantBundle } = createModules(parts);
  const { awardXp } = progression;
  const loyalty = createLoyalty({ ...common, levelOf });
  const achievements = createAchievements({ ...common, grantBundle, awardXp });
  const quests = createDailyQuests({ ...common, grantBundle, awardXp });
  for (const { consumers } of [progression, loyalty, achievements, quests]) {
    for (const consumer of consumers) outbox.subscribe(consumer);
  }
  const { routes } = createExchange({ ...common, prices: ITEM_PRICES });
  routes.route("/", createShop(common).routes);
  routes.route("/", createRewards(parts).routes);
  routes.route("/", progression.routes);
  routes.route("/", quests.routes);
  return {
    guard: attempts.guard,
    participants: [
      loyalty.settlementParticipant,
      progression.settlementParticipant,
      attempts.participant,
    ],
    routes,
  };
}

/** The document that leads to a rule of the simulation. */
function describeRule(rule: AchievementRule): AchievementDocument {
  const { metric, gameId, minimumPerformance, thresholds, period } = rule;
  return {
    title: { en: rule.id },
    description: { en: "Play." },
    picture: null,
    sortOrder: 1,
    metric,
    gameId,
    minimumPerformance,
    thresholds,
    period:
      period.kind === "window"
        ? { kind: "window", startsOn: toDay(period.startsAt), endsOn: toDay(period.endsAt) }
        : period,
  };
}

/** The platform on PostgreSQL with everything that the simulation knows, except tournaments. */
export async function startAgreement(rules: readonly AchievementRule[]) {
  await using stack = new AsyncDisposableStack();
  let catalog: Catalog | undefined;
  const platform = stack.use(
    await startSessions({
      join: (parts, known) => {
        catalog = known;
        return connect(parts, known);
      },
    }),
  );
  if (catalog === undefined) throw new Error("There is no catalog");
  const { database, clock, logger, outbox, request, run, wallet } = platform;
  await platform.publishGame("memory-grid");
  await platform.publishGame("dungeon-run");
  const options = { database, clock, logger };
  const itemKind = createItemKind(options);
  await applyShippedDefinitions(options, [
    itemKind,
    createLevelTrackKind(options),
    createQuestTemplateKind(options),
  ]);
  const publish = async (kind: DefinitionKind, id: string, document: object): Promise<void> => {
    const plain = z.json().parse(JSON.parse(JSON.stringify(document)));
    const order = { kind, id, version: 1, document: plain, actor: null };
    const result = await publishDefinition(options, order);
    if (result.status !== "accepted") throw new Error(JSON.stringify(result));
  };
  await publish(itemKind, AVATAR, describeItem());
  const achievementKind = createAchievementKind({ ...options, games: catalog });
  for (const rule of rules) await publish(achievementKind, randomUUID(), describeRule(rule));
  outbox.start();
  await ensureSeasons(database, clock());

  const readSeason = async (player: string, seasonId: string) => {
    const row = await database
      .selectFrom("platform.season_progress")
      .select("xp")
      .where("account_id", "=", player)
      .where("season_id", "=", seasonId)
      .executeTakeFirst();
    return { xp: row?.xp ?? 0, level: await run((tx) => levelOf(tx, player, seasonId)) };
  };
  const isPending = () => run((tx) => hasPendingEvents(tx, { occurredBefore: LONG_AFTER }));
  const send = async (player: string, path: string, body?: object): Promise<void> => {
    const answer = await request("POST", path, {
      player,
      key: randomUUID(),
      ...(body !== undefined && { body }),
    });
    if (answer.status >= 300) throw new Error(`${path}: ${JSON.stringify(answer.body)}`);
  };
  /** Until quests, achievements and levels have followed from everything so far. */
  const untilDelivered = async (): Promise<void> => {
    outbox.wake();
    await expect.poll(isPending, { timeout: 20_000, interval: 10 }).toBe(false);
  };

  const owned = stack.move();
  return {
    clock,
    /** The common item that the shop sells. */
    avatar: AVATAR,
    [Symbol.asyncDispose]: () => owned.disposeAsync(),
    send,
    /** A player who has confirmed the address. */
    register: async (): Promise<string> => {
      const player = await platform.createPlayer();
      await run((tx) => wallet.grantEmailBonus(tx, player));
      return player;
    },
    /** Pays a session and plays it to its end. */
    play: async (player: string, session: PaidSession): Promise<void> => {
      const { gameId, stake, continues, performance, chargedAt, settledAt } = session;
      clock.moveTo(chargedAt);
      const { session: started } = await platform.start(player, { gameId, stake });
      const server = platform.createServer(started.id);
      await server.start();
      for (const number of [1, 2] as const) {
        if (number > continues) break;
        await server.askForOffer(number);
        const { status } = await platform.buyContinue(player, started.id, number);
        if (status !== 201) throw new Error(`The continue answered ${status}`);
        await server.lease({ continuesApplied: number });
      }
      clock.moveTo(settledAt);
      const { status, body } = await server.result({ performance, continuesApplied: continues });
      if (status !== 200) throw new Error(JSON.stringify(body));
      await untilDelivered();
    },
    /** Pays a session that never begins. */
    payAndCancel: async (player: string, stake: Stake): Promise<void> => {
      const { session } = await platform.start(player, { stake });
      const { status } = await platform.cancel(player, session.id);
      if (status !== 200) throw new Error(`The cancellation answered ${status}`);
    },
    /** Ends a season as its closing will do, and starts the next one. */
    changeSeason: async (player: string, seasonId: string): Promise<void> => {
      await ensureSeasons(database, clock());
      const { xp, level } = await readSeason(player, seasonId);
      await run((tx) => finalize(tx, seasonId, [{ accountId: player, xp, level }]));
    },
    /** What the player has at the moment. */
    read: async (player: string) => {
      const now = clock();
      const items = await database
        .selectFrom("platform.owned_item")
        .select("item_id")
        .where("account_id", "=", player)
        .execute();
      const boosters = await database
        .selectFrom("platform.booster")
        .select(["kind", "starts_at", "ends_at"])
        .where("account_id", "=", player)
        .where("ends_at", ">", now)
        .execute();
      return {
        ...(await platform.balances(player)),
        ...(await readSeason(player, seasonOf(now))),
        items: items.map(({ item_id: id }) => id).toSorted(),
        boosters: boosters
          .map((row) => describeBooster(row.kind, row.starts_at, row.ends_at))
          .toSorted(),
      };
    },
  };
}

/** Such as `xp 2027-01-20T10:00:00.000Z 2027-01-21T10:00:00.000Z`. */
export const describeBooster = (kind: string, startsAt: Date, endsAt: Date): string =>
  `${kind} ${startsAt.toISOString()} ${endsAt.toISOString()}`;

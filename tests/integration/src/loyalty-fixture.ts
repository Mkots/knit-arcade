import { randomUUID, randomUUIDv7 } from "node:crypto";

import { createDailyRewards } from "@knit-arcade/api/daily-rewards";
import { createLoyalty, loyaltyParticipant } from "@knit-arcade/api/loyalty";
import { ensureSeasons, seasonAfter } from "@knit-arcade/api/seasons";
import { createShop } from "@knit-arcade/api/shop";
import {
  loyaltyGrantsSchema,
  loyaltySchema,
  type SeasonFinalized,
  type TournamentFinalized,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { startSessions } from "./game-sessions/fixture.ts";
import { finalize } from "./season-fixture.ts";
import type { Neighbours, WalletSettings } from "./wallet/fixture.ts";

interface Cause {
  readonly spend?: number;
  readonly chargedAt?: Date;
  readonly gameSessionId?: string;
}

type Results = Parameters<typeof finalize>[2];

/** What progression says about a player in the running season, as each test sets it. */
type LevelOf = () => Promise<number>;

const onLevelOne: LevelOf = () => Promise.resolve(1);

function createModules(parts: Neighbours, levelOf: LevelOf) {
  const { accounts, wallet, ...common } = parts;
  const shared = {
    ...common,
    mediaUrl: "https://assets.example/media",
    webOrigin: "https://knit-arcade.example",
    requirePartOpen: () => Promise.resolve(),
    requireActiveAccount: (tx: Transaction, accountId: string) =>
      accounts.requireActiveAccount(tx, accountId),
    lockAccount: (tx: Transaction, accountId: string) => accounts.lockAccount(tx, accountId),
    lockWallets: wallet.lockWallets,
    balances: wallet.balances,
    post: wallet.post,
  };
  const shop = createShop(shared);
  return {
    options: { ...shared, levelOf },
    shop,
    rewards: createDailyRewards({ ...shared, grantItem: shop.grantItem }),
  };
}

/**
 * Loyalty beside real accounts, sessions, wallet, seasons, boosters and outbox, with a clock that only the test moves. Tournaments and the
 * closing of a season are only there with what they report.
 */
export async function startLoyalty({ addRoutes }: Pick<WalletSettings, "addRoutes"> = {}) {
  let levelOf = onLevelOne;
  const connect = (parts: Neighbours) => createModules(parts, () => levelOf());
  await using stack = new AsyncDisposableStack();
  const platform = stack.use(
    await startSessions({
      createParticipant: (parts) => createLoyalty(connect(parts).options).settlementParticipant,
      addRoutes: (parts) => {
        const { routes } = createLoyalty(connect(parts).options);
        if (addRoutes !== undefined) routes.route("/", addRoutes(parts));
        return routes;
      },
    }),
  );
  const { database, clock, outbox, run, request, accounts, wallet } = platform;
  const { options, rewards } = connect(platform);
  const loyalty = createLoyalty(options);
  stack.defer(loyalty.stop);
  for (const consumer of loyalty.consumers) outbox.subscribe(consumer);
  outbox.start();
  await ensureSeasons(database, clock());

  /** Calls the participant as a settlement does, for sessions whose way there is not the subject. */
  const settle = (
    accountId: string,
    { spend = 50, chargedAt = clock(), gameSessionId = randomUUIDv7() }: Cause = {},
    pool = database,
  ) =>
    run(async (tx) => {
      await accounts.lockAccount(tx, accountId);
      await wallet.lockWallets(tx, [accountId]);
      return loyalty.settlementParticipant.settle(tx, {
        gameSessionId,
        accountId,
        gameId: "meteor-rush",
        definitionVersion: 1,
        tournamentId: null,
        chargedAt,
        settledAt: clock(),
        stake: 50,
        continuesApplied: 0,
        spend,
        outcome: "defeated",
        score: 1,
        performance: 1,
        payout: 0,
        durationMs: 1000,
      });
    }, pool);

  const selectGrants = (accountId: string) =>
    database
      .selectFrom("platform.loyalty_grant")
      .selectAll()
      .where("account_id", "=", accountId)
      .orderBy("id");

  const owned = stack.move();
  return {
    ...platform,
    loyalty,
    loyaltyOptions: options,
    settle,
    setLevel: (read: LevelOf) => {
      levelOf = read;
    },
    /** Starts the platform anew at an instant, so that each test has a first season of its own. */
    startAt: async (instant: string): Promise<void> => {
      await database.deleteFrom("platform.loyalty_grant").execute();
      await database.deleteFrom("platform.loyalty_correction_run").execute();
      await database.deleteFrom("platform.season_result").execute();
      await database.deleteFrom("platform.season").execute();
      clock.moveTo(new Date(instant));
      await ensureSeasons(database, clock());
    },
    /** Moves the clock, and does what a start of the platform does. */
    moveTo: async (instant: string): Promise<void> => {
      clock.moveTo(new Date(instant));
      await ensureSeasons(database, clock());
    },
    /** Makes the results of a season final and reports it, in one transaction as the closing does. */
    finalizeIn: async (tx: Transaction, seasonId: string, results: Results): Promise<void> => {
      await finalize(tx, seasonId, results);
      const payload: SeasonFinalized = {
        seasonId,
        nextSeasonId: seasonAfter(seasonId),
        finalizedAt: clock().toISOString(),
        participants: results.length,
      };
      const occurredAt = clock();
      await outbox.publish(tx, {
        name: "season.finalized",
        version: 1,
        occurredAt,
        accountId: null,
        payload,
      });
    },
    /** A session that the player pays for and plays. The caller decides about its end. */
    begin: async (player: string, change: object = {}) => {
      const { session } = await platform.start(player, change);
      const server = platform.createServer(session.id);
      await server.start();
      return { id: session.id, server };
    },
    giveBooster: (accountId: string) =>
      run((tx) =>
        rewards.grantBundle(tx, {
          accountId,
          source: "quest",
          sourceKey: randomUUID(),
          bundle: { beads: 0, stitches: 0, boosters: ["loyalty"], items: [] },
          occurredAt: clock(),
        }),
      ),
    rewards,
    /** Reports a tournament that ended now, with an entry of each of these players. */
    finalizeTournament: async (
      entries: Readonly<Record<string, number>>,
      endedAt = clock(),
    ): Promise<TournamentFinalized> => {
      const tournament: TournamentFinalized = {
        tournamentId: randomUUIDv7(),
        name: { en: "Winter Weekend" },
        games: ["meteor-rush"],
        endedAt: endedAt.toISOString(),
        participants: 0,
        ranked: [],
        entries: Object.entries(entries).map(([accountId, amount]) => ({
          accountId,
          entryId: randomUUIDv7(),
          amount,
        })),
      };
      await run((tx) =>
        outbox.publish(tx, {
          name: "tournament.finalized",
          version: 1,
          occurredAt: new Date(endedAt.getTime() - 1),
          accountId: null,
          payload: tournament,
        }),
      );
      outbox.wake();
      return tournament;
    },
    /** The grants of a player, the oldest first. */
    readGrants: async (accountId: string) => {
      const rows = await selectGrants(accountId).execute();
      return rows.map(({ cause, base, multiplier, booster, amount, provisional, correction }) => ({
        cause,
        base,
        multiplier,
        booster,
        amount,
        provisional,
        correction,
      }));
    },
    selectGrants,
    /** Every change of stitches by this feature as its kind and amount, the oldest first. */
    readPostings: async (accountId: string): Promise<[kind: string, amount: number][]> =>
      (await platform.readLedger(accountId))
        .filter(({ kind }) => kind.startsWith("loyalty_"))
        .map(({ kind, amount }) => [kind, amount]),
    readOverview: async (player: string) => {
      const { body } = await request("GET", "/v1/loyalty", { player });
      return loyaltySchema.strict().parse(body);
    },
    readList: async (player: string, after?: string) => {
      const query = after === undefined ? "" : `?after=${after}`;
      const { body } = await request("GET", `/v1/loyalty/grants${query}`, { player });
      return loyaltyGrantsSchema.strict().parse(body);
    },
    /** Deletes the account as far as wallet and loyalty are concerned. */
    close: (accountId: string): Promise<void> =>
      run(async (tx) => {
        await accounts.lockAccount(tx, accountId);
        await wallet.walletParticipant.closeAccount(tx, accountId);
        await loyaltyParticipant.closeAccount(tx, accountId);
        await tx
          .updateTable("platform.account")
          .set({
            email: null,
            email_key: null,
            nickname: null,
            nickname_key: null,
            password_hash: null,
            registered_at: null,
            closed_at: clock(),
          })
          .where("id", "=", accountId)
          .execute();
      }),
    [Symbol.asyncDispose]: () => owned.disposeAsync(),
  };
}

export type TestLoyalty = Awaited<ReturnType<typeof startLoyalty>>;

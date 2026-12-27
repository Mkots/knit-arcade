import { randomUUID } from "node:crypto";

import { settledSessions } from "@knit-arcade/api/game-sessions";
import {
  createLeaderboards,
  type LeaderboardsOptions,
  leaderboardsParticipant,
} from "@knit-arcade/api/leaderboards";
import { createProgression, progressionParticipant } from "@knit-arcade/api/progression";
import { ensureSeasons, seasonAfter } from "@knit-arcade/api/seasons";
import { DEFAULT_ITEMS } from "@knit-arcade/api/shop";
import { gameRankingSchema, seasonRankingSchema } from "@knit-arcade/contracts";
import { getValkeyUrl, startValkey } from "@knit-arcade/test-services";
import { Valkey } from "iovalkey";
import { sql } from "kysely";
import { expect } from "vitest";

import { startProfiles } from "./player-profile-support.ts";
import { startProxy } from "./proxy.ts";
import { finalize } from "./season-fixture.ts";

export const GAME = "yarn-chase";

interface RankingSettings {
  readonly settledSessions?: LeaderboardsOptions["settledSessions"];
}

interface Asker {
  readonly player?: string;
  /** With its question mark. */
  readonly query?: string;
}

/**
 * The rankings with real accounts, profiles, games, sessions, XP and seasons, and a Valkey of their own. The clock and the loop only move
 * when the test says so.
 */
export async function startRankings(settings: RankingSettings = {}) {
  await using stack = new AsyncDisposableStack();
  const container = await startValkey();
  stack.defer(async () => {
    await container.stop();
  });
  const proxy = stack.use(await startProxy(new URL(getValkeyUrl(container))));
  // The settings of the API.
  const valkey = new Valkey(`redis://127.0.0.1:${proxy.port}`, {
    maxRetriesPerRequest: 1,
    socketTimeout: 3000,
  });
  valkey.on("error", () => {});
  stack.defer(() => valkey.disconnect());

  let scripts = 0;
  let interruption: { readonly at: number; readonly act: () => Promise<unknown> } | undefined;
  const disturbed: LeaderboardsOptions["valkey"] = {
    unlink: (...keys) => valkey.unlink(...keys),
    eval: async (script, keyCount, ...values) => {
      scripts += 1;
      if (interruption?.at === scripts) {
        const { act } = interruption;
        interruption = undefined;
        await act();
      }
      return valkey.eval(script, keyCount, ...values);
    },
  };

  const modules: ReturnType<typeof createLeaderboards>[] = [];
  const platform = await startProfiles({
    addRoutes: ({ accounts, ...neighbours }) => {
      const created = createLeaderboards({
        ...neighbours,
        accounts,
        valkey: disturbed,
        settledSessions,
        ...settings,
      });
      modules.push(created);
      return created.routes;
    },
  });
  stack.use(platform);
  const [leaderboards] = modules;
  if (leaderboards === undefined) throw new Error("The rankings were not created");
  const { database, clock, logger, run, request, accounts, outbox } = platform;
  for (const consumer of leaderboards.consumers) outbox.subscribe(consumer);
  await ensureSeasons(database, clock());

  const { awardXp } = createProgression({
    database,
    clock,
    logger,
    reportError: () => {},
    lockAccount: (tx, accountId) => accounts.lockAccount(tx, accountId),
    lockWallets: platform.wallet.lockWallets,
    publish: outbox.publish,
    // What a level gives is no matter of the rankings.
    grantBundle: (_tx, { bundle }) =>
      Promise.resolve({
        status: "granted",
        grantId: randomUUID(),
        repeated: false,
        beads: 0,
        stitches: 0,
        boosters: [],
        items: (bundle.items ?? []).map((itemId) => ({
          itemId,
          outcome: "granted" as const,
          stitches: 0,
        })),
      }),
    presentItem: () => {
      throw new Error("Nobody looks at an item here");
    },
  });

  const owned = stack.move();
  return {
    ...platform,
    leaderboards,
    proxy,
    /** Loses everything that the store has, or some of its keys, as an eviction does. */
    lose: async (pattern = "*"): Promise<number> => {
      const keys = await valkey.keys(pattern);
      return keys.length === 0 ? 0 : valkey.del(...keys);
    },
    storedKeys: (pattern = "*") => valkey.keys(pattern),
    /** Does something right before the script with this number from now on. */
    interrupt: (number: number, act: () => Promise<unknown>): void => {
      interruption = { at: scripts + number, act };
    },
    countLogs: (message: string): number => platform.logs().split(`"msg":"${message}"`).length - 1,
    moveTo: async (instant: string): Promise<void> => {
      clock.moveTo(new Date(instant));
      await ensureSeasons(database, clock());
    },
    award: (accountId: string, xp: number, occurredAt = clock()) =>
      run((tx) =>
        awardXp(tx, {
          accountId,
          source: "session",
          sourceId: randomUUID(),
          baseXp: xp,
          occurredAt,
        }),
      ),
    /** Adds players with XP at once, without any event. Returns them in the order of their XP. */
    addPlayers: async (count: number, highestXp = 100_000): Promise<string[]> => {
      const { rows } = await sql<{ id: string }>`
        with added as (
          insert into platform.account
            (id, email, email_key, nickname, nickname_key, password_hash, registered_at)
          select id, id || '@example.com', id || '@example.com', 'Purl' || right(id::text, 12),
            'purl' || right(id::text, 12), 'none', ${clock()}
          from (select gen_random_uuid() as id from generate_series(1, ${count})) as fresh
          returning id
        ), worn as (
          insert into platform.player_profile
            (account_id, avatar_item_id, frame_item_id, background_item_id, updated_at)
          select id, ${DEFAULT_ITEMS.avatar}, ${DEFAULT_ITEMS.frame}, ${DEFAULT_ITEMS.background}, ${clock()}
          from added
        ), progress as (
          insert into platform.season_progress (account_id, season_id, xp, xp_reached_at)
          select id, ${clock().toISOString().slice(0, 7)}, ${highestXp} + 1 - row_number() over (), ${clock()}
          from added
          returning account_id, xp
        )
        select account_id as id from progress order by xp desc`.execute(database);
      return rows.map(({ id }) => id);
    },
    setXp: async (accountId: string, xp: number, reachedAt: Date): Promise<void> => {
      await database
        .updateTable("platform.season_progress")
        .set({ xp, xp_reached_at: reachedAt })
        .where("account_id", "=", accountId)
        .execute();
    },
    blockUntil: (accountId: string, endsAt: Date | null) =>
      run((tx) =>
        accounts.blockAccount(tx, {
          accountId,
          endsAt,
          reason: "Insulting other players",
          administratorId: randomUUID(),
        }),
      ),
    /** Deletes an account as far as these modules are concerned. */
    closeAccount: async (accountId: string): Promise<void> => {
      await platform.close(accountId);
      await run(async (tx) => {
        await progressionParticipant.closeAccount(tx, accountId);
        await leaderboardsParticipant.closeAccount(tx, accountId);
        await tx.deleteFrom("platform.season_result").where("account_id", "=", accountId).execute();
        await outbox.publish(tx, {
          name: "account.closed",
          version: 1,
          occurredAt: clock(),
          accountId,
          payload: {},
        });
      });
    },
    /** Stands in for the closing of a season (026, stage B): results and event in one transaction. */
    finalize: (seasonId: string, results: Parameters<typeof finalize>[2]) =>
      run(async (tx) => {
        await finalize(tx, seasonId, results);
        await outbox.publish(tx, {
          name: "season.finalized",
          version: 1,
          occurredAt: new Date(clock().getTime() - 1),
          accountId: null,
          payload: {
            seasonId,
            nextSeasonId: seasonAfter(seasonId),
            finalizedAt: clock().toISOString(),
            participants: results.length,
          },
        });
      }),
    ask: (path: string, { player, query = "" }: Asker = {}) =>
      request("GET", `/v1/leaderboards/${path}${query}`, {
        ...(player !== undefined && { player }),
      }),
    readSeason: async ({ player, query = "" }: Asker = {}) => {
      const { status, body } = await request("GET", `/v1/leaderboards/season${query}`, {
        ...(player !== undefined && { player }),
      });
      expect(status).toBe(200);
      return seasonRankingSchema.strict().parse(body);
    },
    readGame: async ({ player, query = "" }: Asker = {}) => {
      const { status, body } = await request("GET", `/v1/leaderboards/games/${GAME}${query}`, {
        ...(player !== undefined && { player }),
      });
      expect(status).toBe(200);
      return gameRankingSchema.strict().parse(body);
    },
    [Symbol.asyncDispose]: async () => {
      await leaderboards.stop();
      await owned.disposeAsync();
    },
  };
}

export type TestRankings = Awaited<ReturnType<typeof startRankings>>;

/** Places and nicknames of a list, which is all that most tests compare. */
export const placesOf = (
  entries: readonly { place: number; player: { nickname: string } | null }[],
): string[] => entries.map(({ place, player }) => `${place} ${player?.nickname ?? "nobody"}`);

/** What `placesOf` gives for these players from a place on. */
export const expectedPlaces = (accountIds: readonly string[], firstPlace = 1): string[] =>
  accountIds.map((id, index) => `${firstPlace + index} Purl${id.slice(-12)}`);

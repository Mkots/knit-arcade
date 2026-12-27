import { randomUUID } from "node:crypto";

import type { Transaction } from "@knit-arcade/database";

import { describeFailure } from "../../migration-failure.ts";
import { withinTime } from "../../within-time.ts";
import type { EventConsumer } from "../outbox/index.ts";
import { seasonXp } from "../progression/index.ts";
import { openSeasons } from "../seasons/index.ts";
import type { LeaderboardsOptions } from "./dependencies.ts";
import { createRankingStore, type Generation } from "./ranking-store.ts";

const RUN_EVERY_MS = 500;
/** Every fourth run also looks for blocks and seasons, and builds what is missing. */
const LOOK_EVERY_RUNS = 4;
/** PostgreSQL answers a reader that would wait longer. */
const READ_TIMEOUT_MS = 200;
const RENEW_AFTER_MS = 60 * 60 * 1000;

type Store = ReturnType<typeof createRankingStore>;

interface KeptSeason {
  /** What readers get. Without it, they get their answer from PostgreSQL. */
  current: Generation | undefined;
  /** By the clock of the process, which nobody can set. */
  builtAt: number;
  /** Accounts whose entry may be outdated. */
  readonly changed: Set<string>;
}

export interface Projector {
  /** Notes who changed. It writes nothing, so a failure of the store never holds up an event. */
  readonly consumer: EventConsumer;
  /** The stored ranking, or nothing while there is no complete one. */
  readonly read: (
    seasonId: string,
    question: Parameters<Store["read"]>[1],
  ) => ReturnType<Store["read"]>;
  /** One run of the loop, for tests. It never overlaps with another one. */
  readonly run: () => Promise<void>;
  readonly start: () => void;
  readonly stop: () => Promise<void>;
}

/**
 * Keeps the stored rankings of all seasons that are not final equal to the XP in PostgreSQL. Only the process knows which generation is the
 * current one, so another process builds all of them again.
 */
export function createProjector({
  database,
  valkey,
  clock,
  logger,
  accounts,
}: Pick<LeaderboardsOptions, "database" | "valkey" | "clock" | "logger" | "accounts">): Projector {
  const store = createRankingStore(valkey);
  const seasons = new Map<string, KeptSeason>();
  let blocked: ReadonlySet<string> = new Set();
  let isFailing = false;
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<unknown> | undefined;

  /** What stays if this fails expires by itself. */
  const discard = (generation: Generation | undefined): void => {
    if (generation !== undefined) void store.drop(generation).catch(() => {});
  };

  /** A block can end without any event, so whoever joined or left the list since the last time counts as changed. */
  // [impl:leaderboards/fr-011#1]
  const readBlocked = async (tx: Transaction): Promise<ReadonlySet<string>> => {
    const present = new Set(await accounts.blockedAccounts(tx, clock()));
    for (const accountId of present) if (!blocked.has(accountId)) noteChange(accountId);
    for (const accountId of blocked) if (!present.has(accountId)) noteChange(accountId);
    blocked = present;
    return present;
  };
  const noteChange = (accountId: string): void => {
    for (const { changed } of seasons.values()) changed.add(accountId);
  };

  // [impl:leaderboards/fr-012#1]
  const look = async (): Promise<void> => {
    const open = await database.transaction().execute(async (tx) => {
      await readBlocked(tx);
      return openSeasons(tx, clock());
    });
    for (const seasonId of open) {
      if (seasons.has(seasonId)) continue;
      seasons.set(seasonId, { current: undefined, builtAt: 0, changed: new Set() });
    }
    // The results of the others are final, and are read from there.
    for (const [seasonId, { current }] of seasons) {
      if (open.includes(seasonId)) continue;
      seasons.delete(seasonId);
      discard(current);
    }
  };

  /** Writes what the changed accounts have now, whatever their events said and in whatever order they came. */
  // [impl:leaderboards/fr-007#1]
  const applyChanges = async (
    generation: Generation,
    { changed }: KeptSeason,
  ): Promise<boolean> => {
    const { seasonId } = generation;
    const accountIds = [...changed];
    if (accountIds.length === 0) return true;
    changed.clear();
    const rows = await database.transaction().execute(async (tx) => {
      const exclude = [...(await readBlocked(tx))];
      return seasonXp(tx, { seasonId, accountIds, exclude });
    });
    const standings = new Map(rows.map((row) => [row.accountId, row]));
    return store.apply(
      generation,
      accountIds.map((accountId) => ({ accountId, standing: standings.get(accountId) })),
    );
  };

  /** Builds the ranking beside the present one, and shows it when it is complete. */
  // [impl:leaderboards/fr-008#1]
  const rebuild = async (seasonId: string, season: KeptSeason): Promise<void> => {
    const startedAt = performance.now();
    const generation = { seasonId, id: randomUUID() };
    await store.begin(generation);
    // One question, so that nobody can move from a part that is still to be read to one that was read already.
    const rows = await database.transaction().execute(async (tx) => {
      const exclude = [...(await readBlocked(tx))];
      return seasonXp(tx, { seasonId, exclude });
    });
    const isWritten =
      (await store.apply(
        generation,
        rows.map((standing) => ({ accountId: standing.accountId, standing })),
      )) && (await applyChanges(generation, season));
    const players = isWritten ? await store.check(generation) : undefined;
    if (players === undefined) {
      discard(season.current);
      discard(generation);
      season.current = undefined;
      logger.warn({ season: seasonId, reason: "lost_while_building" }, "season ranking incomplete");
      return;
    }
    const before = season.current;
    season.current = generation;
    season.builtAt = startedAt;
    const durationMs = Math.round(performance.now() - startedAt);
    logger.info({ season: seasonId, players, durationMs }, "season ranking rebuilt");
    discard(before);
  };

  const refresh = async (seasonId: string, season: KeptSeason, isLook: boolean): Promise<void> => {
    const { current } = season;
    try {
      if (current !== undefined && !(await applyChanges(current, season))) {
        forget(seasonId, current);
      }
      // So that nobody has to read a ranking first to find out that it is gone.
      if (isLook && season.current !== undefined) {
        if ((await store.check(season.current)) === undefined) forget(seasonId, season.current);
      }
      const isOld = performance.now() - season.builtAt > RENEW_AFTER_MS;
      if (isLook && (season.current === undefined || isOld)) await rebuild(seasonId, season);
    } catch (error) {
      // What was taken from the changes may be missing in the ranking now.
      discard(season.current);
      season.current = undefined;
      throw error;
    }
  };

  /** Lets PostgreSQL answer until the ranking was built again. */
  const forget = (seasonId: string, generation: Generation): void => {
    const season = seasons.get(seasonId);
    if (season?.current !== generation) return;
    season.current = undefined;
    discard(generation);
    logger.warn({ season: seasonId, reason: "lost_a_part" }, "season ranking incomplete");
  };

  const runOnce = async (isLook: boolean): Promise<void> => {
    try {
      if (isLook) await look();
      for (const [seasonId, season] of seasons) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other, to be light on both stores
        await refresh(seasonId, season, isLook);
      }
      if (isFailing) logger.info("season rankings are kept again");
      isFailing = false;
    } catch (error) {
      if (!isFailing) {
        logger.warn({ failure: describeFailure(error) }, "season rankings cannot be kept");
      }
      isFailing = true;
    }
  };

  return {
    consumer: {
      name: "leaderboards.season",
      events: ["xp.awarded", "account.closed"],
      handle: (_tx, _event, accountId) =>
        Promise.resolve(() => {
          if (accountId !== null) noteChange(accountId);
          return Promise.resolve();
        }),
    },
    read: async (seasonId, question) => {
      const current = seasons.get(seasonId)?.current;
      if (current === undefined) return undefined;
      try {
        const ranking = await withinTime(store.read(current, question), READ_TIMEOUT_MS);
        if (ranking === undefined) forget(seasonId, current);
        return ranking;
      } catch {
        // The loop notices the same failure, and says so once.
        return undefined;
      }
    },
    run: () => runOnce(true),
    start: () => {
      let runs = 0;
      const next = (): void => {
        if (running !== undefined) return;
        running = runOnce(runs % LOOK_EVERY_RUNS === 0).finally(() => {
          running = undefined;
        });
        runs += 1;
      };
      next();
      timer = setInterval(next, RUN_EVERY_MS);
    },
    stop: async () => {
      clearInterval(timer);
      await running;
    },
  };
}

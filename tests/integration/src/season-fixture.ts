import { randomUUIDv7 } from "node:crypto";
import { Writable } from "node:stream";

import { seasonOrder } from "@knit-arcade/api/leaderboards";
import { createLogger } from "@knit-arcade/api/logger";
import { createOutbox } from "@knit-arcade/api/outbox";
import { seasonStandings } from "@knit-arcade/api/progression";
import {
  boundsOf,
  createSeasonClosing,
  ensureSeasons,
  type SeasonClosing,
  type SeasonClosingOptions,
} from "@knit-arcade/api/seasons";
import { domainEventPayloads, seasonFinalizedSchema } from "@knit-arcade/contracts";
import { createDatabase, type Database, type Transaction } from "@knit-arcade/database";
import { createClock, type TestClock } from "@knit-arcade/properties";
import { ownServices } from "@knit-arcade/test-services";
import { sql } from "kysely";
import { expect, vi } from "vitest";

interface Result {
  readonly accountId?: string;
  readonly level: number;
  readonly xp?: number;
  readonly place?: number | null;
}

interface SeasonFixture extends AsyncDisposable {
  readonly database: Database;
  readonly databaseUrl: string;
  readonly valkeyUrl: string;
  readonly clock: TestClock;
  /** Runs in one transaction, as a module of the platform does. */
  readonly inTransaction: <T>(run: (tx: Transaction) => Promise<T>) => Promise<T>;
  /** Empties all tables of seasons, and starts the platform at this instant. */
  readonly startAt: (instant: string) => Promise<void>;
  /** Moves the clock, and does what a start of the backend does. */
  readonly restartAt: (instant: string) => Promise<void>;
  /** Stands in for the closing: stores the results, and makes them final at the end of the season. */
  readonly finalize: (seasonId: string, results?: readonly Result[]) => Promise<void>;
}

/** A database with seasons, and a clock that only the test moves. */
export async function startSeasons(suite: string): Promise<SeasonFixture> {
  await using stack = new AsyncDisposableStack();
  const services = stack.use(await ownServices(suite));
  const { databaseUrl, valkeyUrl } = services;
  const database = createDatabase({ url: databaseUrl, onError: () => {} });
  stack.defer(() => database.destroy());
  const clock = createClock(new Date("2027-01-01T00:00:00.000Z"));
  const restartAt = async (instant: string): Promise<void> => {
    clock.moveTo(new Date(instant));
    await ensureSeasons(database, clock());
  };
  const owned = stack.move();
  return {
    database,
    databaseUrl,
    valkeyUrl,
    clock,
    inTransaction: (run) => database.transaction().execute(run),
    startAt: async (instant) => {
      await database.deleteFrom("platform.season_result").execute();
      await database.deleteFrom("platform.season_definition").execute();
      await database.deleteFrom("platform.season").execute();
      await restartAt(instant);
    },
    restartAt,
    finalize: async (seasonId, results = []) => {
      await database.transaction().execute((tx) => finalize(tx, seasonId, results));
    },
    [Symbol.asyncDispose]: () => owned.disposeAsync(),
  };
}

export async function finalize(
  tx: Transaction,
  seasonId: string,
  results: readonly Result[],
): Promise<void> {
  const rows = results.map(({ accountId = randomUUIDv7(), level, xp = 1, place }, index) => ({
    season_id: seasonId,
    account_id: accountId,
    level,
    xp,
    place: place === undefined ? index + 1 : place,
  }));
  if (rows.length > 0) await tx.insertInto("platform.season_result").values(rows).execute();
  await tx
    .updateTable("platform.season")
    .set({ finalized_at: boundsOf(seasonId).endsAt })
    .where("id", "=", seasonId)
    .execute();
}

interface Reached {
  readonly seasonId?: string;
  readonly xp: number;
  readonly reachedAt?: string;
}

/**
 * The closing with the real standings, order and events. What is open and who is blocked is what the test says, and the clock only moves
 * with the test.
 */
export async function startClosing(suite: string) {
  const seasons = await startSeasons(suite);
  const { database, databaseUrl, clock } = seasons;
  const lines: string[] = [];
  const reports: { readonly message: string; readonly id: string }[] = [];
  const logger = createLogger(
    "debug",
    new Writable({
      write: (chunk: Buffer, _encoding, done) => {
        lines.push(chunk.toString());
        done();
      },
    }),
  );
  const open = new Set<string>();
  const asked: string[] = [];
  const blocked = new Set<string>();
  const outbox = createOutbox({ database, logger, now: clock, payloads: domainEventPayloads });
  const ask = (name: string) => () => {
    asked.push(name);
    return Promise.resolve(open.has(name));
  };
  const options: SeasonClosingOptions = {
    database,
    clock,
    logger,
    reportError: (error, id) => void reports.push({ message: String(error), id }),
    conditions: {
      sessions: ask("sessions"),
      tournaments: ask("tournaments"),
      events: ask("events"),
    },
    standings: seasonStandings,
    order: seasonOrder,
    blockedAccounts: () => Promise.resolve([...blocked]),
    publish: outbox.publish,
    wake: () => {},
  };
  const pools: Database[] = [];
  const createClosing = (change: Partial<SeasonClosingOptions> = {}): SeasonClosing =>
    createSeasonClosing({ ...options, ...change });

  return {
    ...seasons,
    options,
    /** The names of the conditions that are not met. */
    open,
    /** The conditions that were asked for, in their order. */
    asked,
    blocked,
    reports,
    logs: () => lines.map((line): Record<string, unknown> => JSON.parse(line)),
    closing: createClosing(),
    createClosing,
    /** A closing with connections of its own, as in a second process. */
    createOther: (): SeasonClosing => {
      const pool = createDatabase({ url: databaseUrl, onError: () => {} });
      pools.push(pool);
      return createClosing({ database: pool });
    },
    startAt: async (instant: string): Promise<void> => {
      open.clear();
      asked.length = 0;
      blocked.clear();
      reports.length = 0;
      lines.length = 0;
      await database.deleteFrom("platform.season_progress").execute();
      await database.deleteFrom("platform.outbox_event").execute();
      await seasons.startAt(instant);
    },
    /** A player with an account, and with XP by season. */
    addPlayer: async (...reached: readonly Reached[]): Promise<string> => {
      const id = randomUUIDv7();
      const nickname = `purl-${id.slice(-12)}`;
      const now = clock();
      await database
        .insertInto("platform.account")
        .values({
          id,
          email: `${nickname}@example.com`,
          email_key: `${nickname}@example.com`,
          nickname,
          nickname_key: nickname,
          password_hash: "none",
          registered_at: now,
        })
        .execute();
      const rows = reached.map(({ seasonId = "2027-01", xp, reachedAt }) => ({
        account_id: id,
        season_id: seasonId,
        xp,
        xp_reached_at: reachedAt === undefined ? now : new Date(reachedAt),
      }));
      if (rows.length > 0) {
        await database.insertInto("platform.season_progress").values(rows).execute();
      }
      return id;
    },
    readSeason: (id: string) =>
      database
        .selectFrom("platform.season")
        .select(["finalized_at as finalizedAt", "waiting_for as waitingFor"])
        .where("id", "=", id)
        .executeTakeFirstOrThrow(),
    /** Results by place, and those without one at the end, whatever the state of the season. */
    readResults: (id: string) => readResults(database, id),
    readAnnouncements: () => readAnnouncements(database),
    [Symbol.asyncDispose]: async () => {
      await Promise.all(pools.map((pool) => pool.destroy()));
      await seasons[Symbol.asyncDispose]();
    },
  };
}

export type TestClosing = Awaited<ReturnType<typeof startClosing>>;

/** Results by place, and those without one at the end, whatever the state of the season. */
export function readResults(database: Database, seasonId: string) {
  return database
    .selectFrom("platform.season_result")
    .select(["account_id as accountId", "level", "xp", "place"])
    .where("season_id", "=", seasonId)
    .orderBy("place", (order) => order.asc().nullsLast())
    .orderBy("account_id")
    .execute();
}

/** What was reported about the end of seasons, the oldest first. */
export async function readAnnouncements(database: Database) {
  const rows = await database
    .selectFrom("platform.outbox_event")
    .select(["occurred_at as occurredAt", "account_id as accountId", "payload"])
    .where("name", "=", "season.finalized")
    .orderBy("position")
    .execute();
  return rows.map(({ payload, ...envelope }) =>
    Object.assign(envelope, { payload: seasonFinalizedSchema.strict().parse(payload) }),
  );
}

/** Waits until this many statements wait for a lock of another transaction. */
export async function expectWaiting(database: Database, count: number): Promise<void> {
  await vi.waitFor(
    async () => {
      const { rows } = await sql<{ waiting: number }>`
        select count(*)::integer as waiting from pg_stat_activity
        where datname = current_database() and wait_event_type = 'Lock'`.execute(database);
      expect(rows[0]?.waiting).toBe(count);
    },
    { timeout: 10_000 },
  );
}

import { randomUUID, randomUUIDv7 } from "node:crypto";

import type { GameSessionSettled } from "@knit-arcade/contracts";
import { createDatabase, type Database, type Transaction } from "@knit-arcade/database";
import { migrate, startPostgres } from "@knit-arcade/test-services";
import { sql } from "kysely";

/** A clock that only moves when the test says so. */
export function createClock(start: string) {
  let time = Date.parse(start);
  return {
    now: () => new Date(time),
    advance: (milliseconds: number) => {
      time += milliseconds;
    },
  };
}

interface TestDatabase extends AsyncDisposable {
  readonly url: string;
  readonly database: Database;
  /** Another pool, as a second process has it. */
  readonly connect: () => Database;
}

/** A migrated PostgreSQL with stand-ins for the tables of features that do not exist yet. */
export async function startTestDatabase(): Promise<TestDatabase> {
  const postgres = await startPostgres();
  const url = postgres.getConnectionUri();
  const pools: Database[] = [];
  const connect = () => {
    const pool = createDatabase({ url, onError: () => {} });
    pools.push(pool);
    return pool;
  };
  await migrate(url);
  const database = connect();
  await sql`create table public.test_account (id uuid primary key, beads integer not null)`.execute(
    database,
  );
  return {
    url,
    database,
    connect,
    [Symbol.asyncDispose]: async () => {
      await Promise.all(pools.map((pool) => pool.destroy()));
      await postgres.stop();
    },
  };
}

export async function createAccount(database: Database): Promise<string> {
  const id = randomUUIDv7();
  await sql`insert into public.test_account values (${id}, 1000)`.execute(database);
  return id;
}

/** Stands in for `lockAccount` of the module of accounts. */
export async function lockAccount(transaction: Transaction, accountId: string): Promise<void> {
  await sql`select id from public.test_account where id = ${accountId} for update`.execute(
    transaction,
  );
}

/** What a settlement says about a session that was charged and settled at these instants. */
export function describeSettlement(chargedAt: Date, settledAt: Date, score = 1728) {
  return {
    gameSessionId: randomUUIDv7(),
    gameId: "meteor-rush",
    definitionVersion: 3,
    tournamentId: null,
    chargedAt: chargedAt.toISOString(),
    settledAt: settledAt.toISOString(),
    stake: 50,
    continuesApplied: 1,
    spend: 75,
    outcome: "defeated",
    score,
    performance: 720,
    payout: 54,
    durationMs: 84_200,
  } satisfies GameSessionSettled;
}

/** The columns of a session that was just charged. */
export function describeCharge(accountId: string, chargedAt: Date) {
  return {
    id: randomUUIDv7(),
    account_id: accountId,
    start_key: randomUUID(),
    requested: JSON.stringify({ gameId: "meteor-rush", stake: 50, tournamentId: null }),
    game_id: "meteor-rush",
    definition_version: 3,
    module_id: "meteor-rush",
    module_major: 1,
    max_score: 100_000,
    min_duration_seconds: 5,
    stake: 50,
    state: "charged",
    charged_at: chargedAt,
  };
}

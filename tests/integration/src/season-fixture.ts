import { randomUUIDv7 } from "node:crypto";

import { boundsOf, ensureSeasons } from "@knit-arcade/api/seasons";
import { createDatabase, type Database, type Transaction } from "@knit-arcade/database";
import { createClock, type TestClock } from "@knit-arcade/properties";
import { ownServices } from "@knit-arcade/test-services";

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

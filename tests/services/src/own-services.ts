import type { StartedTestContainer } from "testcontainers";

import { getValkeyUrl, migrate, startPostgres, startValkey } from "./containers.ts";
import { refuseProduction } from "./refuse-production.ts";

interface OwnServices extends AsyncDisposable {
  /** A database with the current schema, and without data. */
  readonly databaseUrl: string;
  readonly valkeyUrl: string;
  /** To look into the store, or to stop it. */
  readonly valkey: StartedTestContainer;
}

/** Stores that only this suite uses, and that are gone with it. The name shows up in the messages of the database. */
// [impl:platform-quality/fr-003#1]
export async function ownServices(suite: string): Promise<OwnServices> {
  await using stack = new AsyncDisposableStack();
  const [postgres, valkey] = await Promise.all([startPostgres(suite), startValkey()]);
  stack.defer(async () => {
    await Promise.all([postgres.stop(), valkey.stop()]);
  });
  const databaseUrl = postgres.getConnectionUri();
  const valkeyUrl = getValkeyUrl(valkey);
  await Promise.all([databaseUrl, valkeyUrl].map((address) => refuseProduction(address)));
  await migrate(databaseUrl);
  const owned = stack.move();
  return {
    databaseUrl,
    valkeyUrl,
    valkey,
    [Symbol.asyncDispose]: () => owned.disposeAsync(),
  };
}

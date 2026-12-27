import { Kysely, type Transaction as KyselyTransaction, PostgresDialect } from "kysely";
import { Pool } from "pg";

import type { DB } from "./generated/types.ts";

export type Database = Kysely<DB>;
export type Transaction = KyselyTransaction<DB>;

export interface DatabaseOptions {
  readonly url: string;
  /** Called when an idle connection breaks. The pool replaces it by itself. */
  readonly onError: (error: Error) => void;
  /** How long a caller waits for a connection, also while all of them are in use. By default 2 seconds. */
  readonly connectionTimeoutMs?: number;
}

/** Opens a pool of connections. The caller ends it with `destroy()`. */
export function createDatabase({
  url,
  onError,
  connectionTimeoutMs = 2000,
}: DatabaseOptions): Database {
  const pool = new Pool({
    connectionString: url,
    connectionTimeoutMillis: connectionTimeoutMs,
    max: 10,
    // Lets the operating system find connections that went silent without being closed.
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
  });
  pool.on("error", onError);
  // The pool only listens to idle connections. Without a listener, one that breaks between two statements of a transaction would
  // end the process. The next statement fails and tells the caller.
  pool.on("connect", (client) => client.on("error", () => {}));
  return new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });
}

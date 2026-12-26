import { cp, mkdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";

import { run } from "./run.ts";

const DATABASE = "rustrak.db";
const MAPS = "sourcemaps";

/** Tables that hold a credential, or belong to an account. Others follow, because they refer to them. */
const PRIVATE_TABLES = [
  "auth_tokens",
  "invitations",
  "sessions",
  "users",
  "alert_integrations",
  "github_app",
  "oauth_codes",
  "oauth_grants",
  "oauth_spent_refresh_tokens",
];
const PRIVATE_COLUMN = /(^|_)(token|secret|password|credentials|hash)(_hash)?$/;

/** Copies the data of the error tracking while it runs, without any credential. */
// [impl:production-infrastructure/fr-030#2]
export async function copyErrors(source: string, archive: string, directory: string) {
  await mkdir(directory, { recursive: true });
  const target = join(directory, DATABASE);
  const live = new DatabaseSync(join(source, DATABASE));
  try {
    await backup(live, target);
  } finally {
    live.close();
  }
  removeCredentials(target);

  const maps = join(source, MAPS);
  const hasMaps = (await stat(maps).catch(() => undefined))?.isDirectory() ?? false;
  if (hasMaps) await cp(maps, join(directory, MAPS), { recursive: true });
  await run("tar", ["-czf", archive, "-C", directory, "."]);
}

function removeCredentials(file: string): void {
  const database = new DatabaseSync(file);
  try {
    database.exec("pragma secure_delete = on");
    for (const table of PRIVATE_TABLES) database.exec(`delete from ${table}`);
    database.exec("update projects set sentry_key = randomblob(16)");
    const left = findCredentials(database);
    // A later version may keep them somewhere else. No backup is better than one with a token.
    if (left.length > 0) throw new Error(`Unknown credentials in ${left.join(", ")}`);
    // Removed rows stay readable in free pages until the file is written again.
    database.exec("pragma journal_mode = delete; vacuum");
  } finally {
    database.close();
  }
}

function findCredentials(database: DatabaseSync): string[] {
  const columns = database
    .prepare(
      `select t.name as "table", c.name as "column"
       from sqlite_schema t, pragma_table_info(t.name) c where t.type = 'table'`,
    )
    .all()
    .map((row) => ({ table: String(row["table"]), column: String(row["column"]) }));
  return columns
    .filter(({ column }) => PRIVATE_COLUMN.test(column) && !PUBLIC_HASHES.has(column))
    .filter(
      ({ table, column }) =>
        database.prepare(`select 1 from "${table}" where "${column}" is not null limit 1`).get() !==
        undefined,
    )
    .map(({ table, column }) => `${table}.${column}`);
}

/** Identify an error or a file, and protect nothing. */
const PUBLIC_HASHES = new Set(["grouping_key_hash", "content_hash"]);

/** Unpacks the copy, and throws if its database is not intact. Returns the number of its events. */
export async function unpackErrors(archive: string, directory: string): Promise<number> {
  await mkdir(directory, { recursive: true });
  await run("tar", ["-xzf", archive, "-C", directory]);
  const database = new DatabaseSync(join(directory, DATABASE));
  try {
    const [state] = database.prepare("pragma integrity_check").all();
    if (state?.["integrity_check"] !== "ok") {
      throw new Error("The database of the error tracking is damaged");
    }
    return Number(database.prepare("select count(*) as count from events").get()?.["count"]);
  } finally {
    database.close();
  }
}

/** Replaces the data of the error tracking, which must be stopped. The projects get the keys that the applications use. */
export async function replaceErrors(
  directory: string,
  target: string,
  keys: Readonly<Record<string, string>>,
): Promise<void> {
  const database = new DatabaseSync(join(directory, DATABASE));
  try {
    const update = database.prepare("update projects set sentry_key = unhex(?) where id = ?");
    for (const [id, key] of Object.entries(keys)) update.run(key, Number(id));
  } finally {
    database.close();
  }
  // In the same volume, so that each rename is one step.
  const staging = join(target, ".restored");
  await rm(staging, { recursive: true, force: true });
  await cp(directory, staging, { recursive: true });
  await Promise.all(
    ["-wal", "-shm"].map((end) => rm(join(target, DATABASE + end), { force: true })),
  );
  await rename(join(staging, DATABASE), join(target, DATABASE));
  await rm(join(target, MAPS), { recursive: true, force: true });
  await mkdir(join(staging, MAPS), { recursive: true });
  await rename(join(staging, MAPS), join(target, MAPS));
  await rm(staging, { recursive: true, force: true });
}

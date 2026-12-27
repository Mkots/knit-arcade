import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import { run } from "./run.ts";

/** The server of production comes from the environment of the container, with the names of libpq. */
export async function dumpPlatform(file: string): Promise<void> {
  await run("pg_dump", ["--format=custom", `--file=${file}`]);
}

/** Reads from the database of production, and cannot change it. Returns a line for each row, with commas between the values. */
export async function queryPlatform(sql: string): Promise<string> {
  return run("psql", ["--no-psqlrc", "--csv", "--tuples-only", `--command=${sql}`], {
    PGOPTIONS: "-c default_transaction_read_only=on",
  });
}

/** Restores into a PostgreSQL that only lives inside of this container. Returns what it then has. */
export async function restoreIsolated(dump: string, directory: string) {
  await mkdir(directory, { recursive: true });
  const data = join(directory, "data");
  const environment = {
    PGHOST: directory,
    PGPORT: "5432",
    PGUSER: "postgres",
    PGPASSWORD: "",
    PGDATABASE: "postgres",
  };
  await run("initdb", ["--username=postgres", "--auth=trust", `--pgdata=${data}`], environment);
  const options = `-c listen_addresses='' -c unix_socket_directories='${directory}'`;
  const log = join(directory, "log");
  const start = ["start", "--wait", `--pgdata=${data}`, `--log=${log}`, `--options=${options}`];
  await run("pg_ctl", start, environment);
  try {
    // The roles of production do not exist here.
    const restore = ["--no-owner", "--no-acl", "--exit-on-error", "--dbname=postgres", dump];
    await run("pg_restore", restore, environment);
    return await measureContent(environment);
  } finally {
    await run("pg_ctl", ["stop", "--wait", "--mode=immediate", `--pgdata=${data}`], environment);
  }
}

/** Counts tables and rows. The checksum does not depend on the order of the rows. */
async function measureContent(environment: Readonly<Record<string, string>>) {
  const query = async (sql: string) =>
    (await run("psql", ["-XAt", "-F,", "-c", sql], environment)).trim();
  const list = await query(
    `select format('%I.%I', schemaname, tablename) from pg_tables
     where schemaname not in ('pg_catalog', 'information_schema') order by 1`,
  );
  const tables = list.split("\n").filter(Boolean);
  let rows = 0;
  let checksum = 0n;
  for (const table of tables) {
    const sql = `select count(*), coalesce(sum(hashtextextended(t::text, 0)::numeric), 0) from ${table} t`;
    // oxlint-disable-next-line eslint/no-await-in-loop -- this container has little memory
    const [count = "0", sum = "0"] = (await query(sql)).split(",");
    rows += Number(count);
    checksum += BigInt(sum);
  }
  return { tables: tables.length, rows, checksum: String(checksum) };
}

interface Login {
  readonly user: string;
  readonly password: string;
}

/** Replaces everything in the database of production, or nothing. */
export async function replacePlatform(dump: string, directory: string, login: Login) {
  const script = join(directory, "platform.sql");
  // With the owners, because the schema of the content management belongs to a role of its own.
  await run("pg_restore", [`--file=${script}`, dump]);
  await run(
    "psql",
    [
      "--no-psqlrc",
      "--quiet",
      "--single-transaction",
      "--set=ON_ERROR_STOP=1",
      "--command=drop owned by current_user cascade",
      "--command=drop schema if exists cms cascade",
      `--file=${script}`,
    ],
    { PGUSER: login.user, PGPASSWORD: login.password },
  );
}

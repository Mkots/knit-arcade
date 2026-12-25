import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { createDatabase, migrateToLatest } from "@knit-arcade/database";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { GenericContainer, type StartedTestContainer, Wait } from "testcontainers";
import { parse } from "yaml";
import { z } from "zod";

const root = new URL("../../../", import.meta.url);
const VALKEY_PORT = 6379;
const imageSchema = z.object({ image: z.string() });
const composeSchema = z.object({
  services: z.object({ postgres: imageSchema, valkey: imageSchema }),
});

/** Tests use the same images as local development. */
async function readImages(): Promise<{ postgres: string; valkey: string }> {
  const { services } = composeSchema.parse(
    parse(await readFile(new URL("compose.yaml", root), "utf8")),
  );
  return { postgres: services.postgres.image, valkey: services.valkey.image };
}

/** An empty PostgreSQL that belongs to the caller. */
export async function startPostgres(): Promise<StartedPostgreSqlContainer> {
  return new PostgreSqlContainer((await readImages()).postgres).start();
}

/** A Valkey with the committed configuration that belongs to the caller. */
export async function startValkey(): Promise<StartedTestContainer> {
  // The Valkey module of Testcontainers replaces the command, so it cannot use our configuration.
  const target = "/etc/valkey/valkey.conf";
  return new GenericContainer((await readImages()).valkey)
    .withExposedPorts(VALKEY_PORT)
    .withCopyFilesToContainer([
      { source: fileURLToPath(new URL("infrastructure/docker/valkey.conf", root)), target },
    ])
    .withCommand(["valkey-server", target])
    .withWaitStrategy(Wait.forLogMessage("Ready to accept connections"))
    .start();
}

/** The current address of a Valkey. It can change when the container restarts. */
export function getValkeyUrl(valkey: StartedTestContainer): string {
  return `redis://${valkey.getHost()}:${valkey.getMappedPort(VALKEY_PORT)}`;
}

/** Applies all migrations to a database. */
export async function migrate(url: string): Promise<string[]> {
  const database = createDatabase({ url, onError: () => {} });
  try {
    return await migrateToLatest(database);
  } finally {
    await database.destroy();
  }
}

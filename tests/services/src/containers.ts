import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { createDatabase, migrateToLatest } from "@knit-arcade/database";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { GenericContainer, type StartedTestContainer, Wait } from "testcontainers";
import { parse } from "yaml";
import { z } from "zod";

const root = new URL("../../../", import.meta.url);
const VALKEY_PORT = 6379;
const SMTP_PORT = 1025;
const MAILBOX_PORT = 8025;
const imageSchema = z.object({ image: z.string() });
const composeSchema = z.object({
  services: z.object({ postgres: imageSchema, valkey: imageSchema, mailpit: imageSchema }),
});

const productionSchema = z.object({
  services: z.object({ valkey: imageSchema.extend({ command: z.array(z.string()) }) }),
});

/** Tests use the same images as local development. */
async function readImages(): Promise<Record<"postgres" | "valkey" | "mailpit", string>> {
  const { services } = composeSchema.parse(
    parse(await readFile(new URL("compose.yaml", root), "utf8")),
  );
  return {
    postgres: services.postgres.image,
    valkey: services.valkey.image,
    mailpit: services.mailpit.image,
  };
}

/** An empty PostgreSQL that belongs to the caller. */
export async function startPostgres(database = "test"): Promise<StartedPostgreSqlContainer> {
  return new PostgreSqlContainer((await readImages()).postgres).withDatabase(database).start();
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

/** An empty Valkey with the settings of production, and with this password. */
export async function startProductionValkey(password: string): Promise<StartedTestContainer> {
  const file = new URL("infrastructure/stacks/data.yaml", root);
  const { valkey } = productionSchema.parse(parse(await readFile(file, "utf8"))).services;
  return new GenericContainer(valkey.image)
    .withExposedPorts(VALKEY_PORT)
    .withEnvironment({ VALKEYCLI_AUTH: password })
    .withCommand(
      // The private network does not exist here, and Compose needs a second dollar sign.
      valkey.command.map((word) =>
        word.replace("--bind 10.87.10.3 127.0.0.1", "--bind 0.0.0.0").replaceAll("$$", () => "$"),
      ),
    )
    .withWaitStrategy(Wait.forLogMessage("Ready to accept connections"))
    .start();
}

/** The current address of a Valkey. It can change when the container restarts. */
export function getValkeyUrl(valkey: StartedTestContainer): string {
  return `redis://${valkey.getHost()}:${valkey.getMappedPort(VALKEY_PORT)}`;
}

/** A mail server that delivers nothing and shows every message, and that belongs to the caller. */
export async function startMailpit(): Promise<StartedTestContainer> {
  return new GenericContainer((await readImages()).mailpit)
    .withExposedPorts(SMTP_PORT, MAILBOX_PORT)
    .withWaitStrategy(Wait.forHttp("/readyz", MAILBOX_PORT))
    .start();
}

/** The present addresses of a mail server: one takes messages, the other one shows them. */
export function getMailpitUrls(mailpit: StartedTestContainer): { smtp: string; mailbox: string } {
  const host = mailpit.getHost();
  return {
    smtp: `smtp://${host}:${mailpit.getMappedPort(SMTP_PORT)}`,
    mailbox: `http://${host}:${mailpit.getMappedPort(MAILBOX_PORT)}`,
  };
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

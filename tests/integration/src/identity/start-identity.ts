import { randomBytes, randomUUID } from "node:crypto";
import { Writable } from "node:stream";

import { createApp } from "@knit-arcade/api/app";
import {
  type AccountParticipant,
  createIdentity,
  type IdentityOptions,
} from "@knit-arcade/api/identity";
import { createLogger } from "@knit-arcade/api/logger";
import { createMailer } from "@knit-arcade/api/mailer";
import { createOutbox } from "@knit-arcade/api/outbox";
import {
  accountStateSchema,
  domainEventPayloads,
  errorEnvelopeSchema,
} from "@knit-arcade/contracts";
import { createDatabase, type Database } from "@knit-arcade/database";
import { getValkeyUrl, migrate, startPostgres, startValkey } from "@knit-arcade/test-services";
import { Valkey } from "iovalkey";
import { sql } from "kysely";
import { vi } from "vitest";

const GATEWAY_KEY = "test-gateway-key-".padEnd(32, "x");
export const WEB_ORIGIN = "https://knit-arcade.example";
export const PASSWORD = `sheep ${randomUUID()}`;
/** Follows all rules, and belongs to nobody. */
export const WRONG_PASSWORD = `wolf ${randomUUID()}`;
const START = new Date("2027-01-04T18:00:00.000Z");

interface Stores extends AsyncDisposable {
  readonly postgres: Awaited<ReturnType<typeof startPostgres>>;
  readonly valkey: Awaited<ReturnType<typeof startValkey>>;
  readonly databaseUrl: string;
}

/** The migrated database and the ephemeral store of one file of tests. */
export async function startStores(): Promise<Stores> {
  const [postgres, valkey] = await Promise.all([startPostgres(), startValkey()]);
  const databaseUrl = postgres.getConnectionUri();
  await migrate(databaseUrl);
  return {
    postgres,
    valkey,
    databaseUrl,
    [Symbol.asyncDispose]: async () => {
      await Promise.all([postgres.stop(), valkey.stop()]);
    },
  };
}

interface IdentitySettings {
  readonly stores: Pick<Stores, "databaseUrl" | "valkey">;
  readonly participants?: readonly AccountParticipant[];
  readonly requirePartOpen?: IdentityOptions["requirePartOpen"];
  readonly grantEmailBonus?: IdentityOptions["grantEmailBonus"];
  /** The routes of other modules, which work with the same database, clock and accounts. */
  readonly createRoutes?: (dependencies: {
    readonly database: Database;
    readonly clock: () => Date;
    readonly accounts: ReturnType<typeof createIdentity>["accounts"];
  }) => ReturnType<typeof createIdentity>["routes"][];
  readonly random?: (size: number) => Buffer;
  readonly smtpUrl?: string;
  readonly databaseUrl?: string;
  readonly valkeyUrl?: string;
}

interface RequestSettings {
  readonly body?: unknown;
  /** The proof of a sign-in session, as the gateway takes it from the cookie. */
  readonly token?: string | undefined;
  readonly key?: string;
  /** The network address of the visitor. */
  readonly network?: string;
  readonly gatewayKey?: string;
}

interface Answer {
  readonly status: number;
  readonly headers: Headers;
  readonly body: unknown;
  /** The proof of a new session. */
  readonly token: string | undefined;
}

interface TestIdentity extends AsyncDisposable {
  readonly database: Database;
  readonly identity: ReturnType<typeof createIdentity>;
  /** Everything that was logged and reported so far. */
  readonly logs: () => string;
  readonly now: () => Date;
  readonly advance: (milliseconds: number) => void;
  readonly send: (method: string, path: string, settings?: RequestSettings) => Promise<Answer>;
}

/** Runs the application of the API inside of the test, with a clock that only the test moves. */
export async function startIdentity(settings: IdentitySettings): Promise<TestIdentity> {
  const { stores, participants = [], random = randomBytes, smtpUrl } = settings;
  const lines: string[] = [];
  const logger = createLogger(
    "debug",
    new Writable({
      write: (chunk: Buffer, _encoding, done) => {
        lines.push(chunk.toString());
        done();
      },
    }),
  );
  const reportError = (error: unknown): void => {
    lines.push(`reported ${String(error)}`);
  };
  let now = START;
  const database = createDatabase({
    url: settings.databaseUrl ?? stores.databaseUrl,
    onError: () => {},
  });
  const valkey = new Valkey(settings.valkeyUrl ?? getValkeyUrl(stores.valkey), {
    maxRetriesPerRequest: 1,
  });
  valkey.on("error", () => {});
  const identity = createIdentity({
    database,
    valkey,
    clock: () => now,
    random,
    logger,
    reportError,
    webOrigin: WEB_ORIGIN,
    mailer:
      smtpUrl === undefined
        ? undefined
        : createMailer({ url: smtpUrl, from: "Knit Arcade <arcade@knit-arcade.example>" }),
    participants,
    requirePartOpen: settings.requirePartOpen ?? (() => Promise.resolve()),
    grantEmailBonus: settings.grantEmailBonus ?? (() => Promise.resolve()),
    publish: createOutbox({ database, logger, now: () => now, payloads: domainEventPayloads })
      .publish,
  });
  const { accounts } = identity;
  const moreRoutes = settings.createRoutes?.({ database, clock: () => now, accounts }) ?? [];
  const app = createApp({
    logger,
    webOrigin: WEB_ORIGIN,
    probes: { database: () => Promise.resolve() },
    reportError,
    platform: {
      gatewayKeys: [GATEWAY_KEY],
      authenticate: identity.authenticate,
      routes: [identity.routes, ...moreRoutes],
    },
  });

  return {
    database,
    identity,
    logs: () => lines.join(""),
    now: () => now,
    advance: (milliseconds) => {
      now = new Date(now.getTime() + milliseconds);
    },
    send: async (method, path, { body, token, key, network, gatewayKey = GATEWAY_KEY } = {}) => {
      const headers = new Headers({
        "x-gateway-key": gatewayKey,
        "x-client-address": network ?? createNetwork(),
      });
      if (token !== undefined) headers.set("authorization", `Bearer ${token}`);
      if (key !== undefined) headers.set("idempotency-key", key);
      const response = await app.request(path, {
        method,
        headers,
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });
      const text = await response.text();
      return {
        status: response.status,
        headers: response.headers,
        body: text === "" ? undefined : JSON.parse(text),
        token: response.headers.get("x-session-start") ?? undefined,
      };
    },
    [Symbol.asyncDispose]: async () => {
      await identity.stop();
      await database.destroy();
      valkey.disconnect();
    },
  };
}

let networks = 0;

/** A network address that no other test uses, so that their limits do not meet. */
export function createNetwork(): string {
  networks += 1;
  return `10.${(networks >> 16) & 255}.${(networks >> 8) & 255}.${networks & 255}`;
}

export function createEmail(): string {
  return `purl-${randomUUID()}@example.com`;
}

/** The stable code of a refusal. */
export function readCode({ body }: Pick<Answer, "body">): string {
  return errorEnvelopeSchema.parse(body).error.code;
}

export function readDetails({ body }: Pick<Answer, "body">): unknown {
  return errorEnvelopeSchema.parse(body).error.details;
}

/** Registers a player with an address of its own. */
export async function registerPlayer(
  { send }: Pick<TestIdentity, "send">,
  email = createEmail(),
): Promise<{ email: string; token: string }> {
  const { status, token } = await send("POST", "/v1/auth/register", {
    key: randomUUID(),
    body: { email, password: PASSWORD },
  });
  if (status !== 201 || token === undefined) throw new Error(`The registration answered ${status}`);
  return { email, token };
}

/** The address of the player to whom a proof belongs, or nothing for a guest. */
export async function readPlayer(
  { send }: Pick<TestIdentity, "send">,
  token: string | undefined,
): Promise<string | undefined> {
  const { status, body } = await send("GET", "/v1/account", { token });
  if (status !== 200) throw new Error(`The account answered ${status}`);
  return accountStateSchema.parse(body).account?.email;
}

/** Signs in and returns the proof of the session, or the code of the refusal. */
export async function signIn(
  { send }: Pick<TestIdentity, "send">,
  email: string,
  password = PASSWORD,
): Promise<{ readonly token?: string | undefined; readonly code?: string }> {
  const answer = await send("POST", "/v1/auth/sign-in", { body: { email, password } });
  return answer.status === 200 ? { token: answer.token } : { code: readCode(answer) };
}

export async function findAccountId(database: Database, email: string): Promise<string> {
  const { id } = await database
    .selectFrom("platform.account")
    .select("id")
    .where("email_key", "=", email.toLowerCase())
    .executeTakeFirstOrThrow();
  return id;
}

/** Everything that the tables of the platform hold, as text. */
export async function readEverything(database: Database): Promise<string> {
  return [...(await readTables(database)).values()].flat().join("\n");
}

/** The rows of each table of the platform, as text. A new table is included by itself. */
export async function readTables(database: Database): Promise<Map<string, string[]>> {
  const { rows: tables } = await sql<{ name: string }>`
    select table_name as name from information_schema.tables where table_schema = 'platform'
  `.execute(database);
  if (tables.length < 7) throw new Error("Tables of the platform are missing");
  const contents = await Promise.all(
    tables.map(async ({ name }) => {
      const { rows } = await sql<{ content: string }>`
        select t::text as content from ${sql.table(`platform.${name}`)} as t
      `.execute(database);
      return [name, rows.map(({ content }) => content)] as const;
    }),
  );
  return new Map(contents);
}

/** Starts requests while the test holds the lock on their account, and releases it when all of them wait for it. */
export async function startTogether<Result>(
  database: Database,
  email: string,
  requests: readonly (() => Promise<Result>)[],
): Promise<Result[]> {
  const { promise: answers, resolve } = Promise.withResolvers<Result[]>();
  await database.transaction().execute(async (tx) => {
    await tx
      .selectFrom("platform.account")
      .select("id")
      .where("email_key", "=", email)
      .forUpdate()
      .executeTakeFirstOrThrow();
    resolve(Promise.all(requests.map((request) => request())));
    await vi.waitFor(
      async () => {
        const { rows } = await sql`
          select from pg_stat_activity
          where datname = current_database() and wait_event_type = 'Lock'
            and query like '%"platform"."account"%for update'
        `.execute(database);
        if (rows.length < requests.length) throw new Error("Not all requests wait for the lock");
      },
      { timeout: 10_000, interval: 20 },
    );
  });
  return answers;
}

import {
  createHash,
  generateKeyPairSync,
  type KeyObject,
  randomUUID,
  sign as signBytes,
} from "node:crypto";
import { once } from "node:events";

import { serve } from "@hono/node-server";
import type { AdminOperations, DefinitionKind } from "@knit-arcade/api/administration";
import { createInternalApp } from "@knit-arcade/api/internal-server";
import { unavailable } from "@knit-arcade/api/refusal";
import {
  DEFINITION_KINDS,
  errorEnvelopeSchema,
  isDefinitionKind,
  type Permission,
  PERMISSIONS,
  pictureSchema,
} from "@knit-arcade/contracts";
import { createDatabase, type Database } from "@knit-arcade/database";
import { sql } from "kysely";
import { pino } from "pino";
import { z } from "zod";

export const administrator = { sub: "0197a000-0000-7000-8000-00000000000a", name: "Mara" };

/** Where a stand-in for a module stores what it accepted, in the transaction that it gets. */
export async function createThings(database: Database): Promise<void> {
  await sql`create table public.thing (id uuid primary key, name text not null)`.execute(database);
}

export async function readThings(database: Database): Promise<string[]> {
  const { rows } = await sql<{ name: string }>`
    select name from public.thing order by name`.execute(database);
  return rows.map(({ name }) => name);
}

const picture = pictureSchema({ maxAlt: 125 });
const thingSchema = z.strictObject({
  name: z.string().trim().min(1).max(40),
  rarity: z.enum(["common", "rare"]),
  // The second one is a picture that the platform ships with.
  picture: z.union([picture, picture.extend({ path: z.literal("items/cap.png") })]).nullish(),
});

/** A kind of another feature. It stores first and refuses afterwards, so a refusal has something to undo. */
export function createThingKind(
  change: Partial<DefinitionKind<z.infer<typeof thingSchema>>> = {},
): DefinitionKind<z.infer<typeof thingSchema>> {
  return {
    kind: "achievement",
    schema: thingSchema,
    withdrawable: true,
    async applyDefinition(tx, { id, document }) {
      if (document === null) {
        await sql`delete from public.thing where id = ${id}`.execute(tx);
        return { status: "accepted" };
      }
      await sql`
        insert into public.thing values (${id}, ${document.name})
        on conflict (id) do update set name = excluded.name`.execute(tx);
      if (document.name !== "Taken") return { status: "accepted" };
      const reason = { field: "name", code: "not_unique", message: "This name is taken" };
      return { status: "refused", reasons: [reason] };
    },
    ...change,
  };
}

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

interface ProofRequest {
  readonly method: string;
  /** The path with its query. */
  readonly path: string;
  readonly key?: string;
  readonly body?: string;
}

/** Writes proofs by the contract and not with the code of the CMS, so that a test can also break each rule. */
export function createProofs(now: () => Date) {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const seconds = () => Math.floor(now().getTime() / 1000);

  return {
    privateKey,
    /** The setting `ADMIN_PROOF_PUBLIC_KEYS`. */
    setting: JSON.stringify({
      "cms-1": Buffer.from(publicKey.export({ format: "jwk" }).x ?? "", "base64url").toString(
        "hex",
      ),
    }),
    keys: new Map([["cms-1", publicKey]]),
    sign(
      { method, path, key = "", body = "" }: ProofRequest,
      claims: object = {},
      { header = {}, signWith = privateKey }: { header?: object; signWith?: KeyObject } = {},
    ): string {
      const request = createHash("sha256").update(`${method}\n${path}\n${key}\n${body}\n`);
      const text = [
        encode({ alg: "EdDSA", kid: "cms-1", ...header }),
        encode({
          iss: "cms",
          aud: "platform-api",
          ...administrator,
          permissions: PERMISSIONS,
          request: request.digest("base64url"),
          iat: seconds(),
          exp: seconds() + 60,
          ...claims,
        }),
      ].join(".");
      return `${text}.${signBytes(null, Buffer.from(text), signWith).toString("base64url")}`;
    },
  };
}

type Proofs = ReturnType<typeof createProofs>;

const notThere = () => Promise.reject(unavailable());

/** Modules that do not answer, for tests that do not need them. */
export const noOperations: AdminOperations = {
  lockAccount: () => Promise.resolve("closed"),
  findAccount: () => Promise.resolve(undefined),
  blockAccount: notThere,
  unblockAccount: notThere,
  balances: notThere,
  levelOf: () => Promise.resolve(undefined),
  adjustBalance: notThere,
  transactionsForAdmin: notThere,
  sessionsForAdmin: notThere,
  cancelTournament: notThere,
};

interface PlatformOptions {
  readonly databaseUrl: string;
  readonly kinds: readonly DefinitionKind[];
  readonly proofs: Pick<Proofs, "keys">;
  readonly clock?: () => Date;
  readonly operations?: AdminOperations;
}

/** The internal listener of the API in the process of the test, so that modules of other features can be replaced. */
export async function startPlatform(options: PlatformOptions) {
  const {
    databaseUrl,
    kinds,
    proofs,
    clock = () => new Date(),
    operations = noOperations,
  } = options;
  const database = createDatabase({ url: databaseUrl, onError: () => {} });
  const app = createInternalApp({
    database,
    logger: pino({ level: "silent" }),
    clock,
    kinds,
    operations,
    proofKeys: proofs.keys,
    reportError: () => {},
  });
  const server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 0 });
  await once(server, "listening");
  const { port } = z.object({ port: z.number() }).parse(server.address());
  return {
    url: `http://127.0.0.1:${port}`,
    database,
    [Symbol.asyncDispose]: async () => {
      await new Promise((resolve) => {
        server.close(resolve);
      });
      await database.destroy();
    },
  };
}

/** Sends requests as the CMS does, each with a proof of its own. */
/** The path of a kind. Those of the lobby are received at an address of their own. */
export const pathOf = (kind: string): string =>
  `/internal/v1/${isDefinitionKind(kind) ? DEFINITION_KINDS[kind].path : "definitions"}/${kind}`;

export function createCaller(
  url: string,
  proofs: Proofs,
  permissions: readonly Permission[] = PERMISSIONS,
  person: { readonly sub: string; readonly name: string } = administrator,
) {
  const claims = { permissions, ...person };
  const send = async (method: string, path: string, value?: object, key?: string) => {
    const body = value === undefined ? undefined : JSON.stringify(value);
    const signed = {
      method,
      path,
      ...(body === undefined ? {} : { body }),
      ...(key === undefined ? {} : { key }),
    };
    const proof = proofs.sign(signed, claims);
    const response = await fetch(url + path, {
      method,
      headers: {
        authorization: `Bearer ${proof}`,
        ...(key === undefined ? {} : { "idempotency-key": key }),
      },
      ...(body === undefined ? {} : { body }),
    });
    const answer: unknown = await response.json();
    return { status: response.status, headers: response.headers, body: answer };
  };
  return {
    send,
    publish: (kind: string, id: string, version: number, document: unknown) =>
      send("PUT", `${pathOf(kind)}/${id}/versions/${version}`, { document }),
  };
}

export function readError(answer: unknown) {
  return errorEnvelopeSchema.parse(answer).error;
}

export const newId = (): string => randomUUID();

/** The entries of the audit in their order, without what differs each time. */
export async function readAudit(database: Database) {
  return database
    .selectFrom("platform.admin_audit_entry")
    .select(["action", "target_type", "target_id", "result", "details", "administrator_name"])
    .orderBy("id")
    .execute();
}

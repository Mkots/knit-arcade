import { createHmac, generateKeyPairSync } from "node:crypto";

import { SETTINGS_ID } from "@knit-arcade/contracts";
import { createDatabase, type Database } from "@knit-arcade/database";
import { getValkeyUrl, migrate, startPostgres, startValkey } from "@knit-arcade/test-services";
import { sql } from "kysely";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { startApi } from "./api-process.ts";
import { createProofs, readError, startPlatform } from "./platform-stand-ins.ts";

const now = new Date("2027-01-20T09:30:00.000Z");
const later = (milliseconds: number) => new Date(now.getTime() + milliseconds);
const path = `/internal/v1/definitions/settings/${SETTINGS_ID}/versions/1`;
const body = JSON.stringify({ document: { contactEmail: "help@example.com" } });
const request = { method: "PUT", path, body };

let postgres: Awaited<ReturnType<typeof startPostgres>>;
let database: Database;

beforeAll(async () => {
  postgres = await startPostgres();
  await migrate(postgres.getConnectionUri());
  database = createDatabase({ url: postgres.getConnectionUri(), onError: () => {} });
});
afterEach(async () => {
  await sql`truncate platform.definition`.execute(database);
});
afterAll(async () => {
  await database.destroy();
  await postgres.stop();
});

const adjust = (amount: number) =>
  JSON.stringify({ currency: "beads", amount, reason: "Lost prize after the failure" });

const count = async (table: "admin_audit_entry" | "admin_command") => {
  const { rows } = await sql<{ count: string }>`
    select count(*) from ${sql.table(`platform.${table}`)}`.execute(database);
  return Number(rows[0]?.count);
};

/** The process under test adds the definitions of the platform by itself, so only settings count. */
const countSettings = async () => {
  const found = await database
    .selectFrom("platform.definition")
    .select("id")
    .where("kind", "=", "settings")
    .execute();
  return found.length;
};

const send = (url: string, authorization?: string) =>
  fetch(url + path, {
    method: "PUT",
    body,
    headers: authorization === undefined ? {} : { authorization },
  });

// [test:content-management/fr-014#1]
it("carries out a request with a valid proof, and none without one or through the public address", async () => {
  const valkey = await startValkey();
  const proofs = createProofs(() => new Date());
  const settings = { ADMIN_PROOF_PUBLIC_KEYS: proofs.setting };
  try {
    await using api = await startApi(postgres.getConnectionUri(), getValkeyUrl(valkey), settings);
    const without = await send(api.internalUrl);
    expect(without.status).toBe(401);
    expect(readError(await without.json()).code).toBe("invalid_proof");

    const proof = `Bearer ${proofs.sign(request)}`;
    const outside = await send(api.url, proof);
    expect(outside.status).toBe(404);
    expect(readError(await outside.json()).code).toBe("not_found");
    expect(await countSettings()).toBe(0);

    expect((await send(api.internalUrl, proof)).status).toBe(200);
    expect(await countSettings()).toBe(1);
  } finally {
    await valkey.stop();
  }
});

it("accepts nobody while no key is configured", async () => {
  const proofs = createProofs(() => now);
  await using platform = await startPlatform({
    databaseUrl: postgres.getConnectionUri(),
    kinds: [],
    proofs: { keys: new Map() },
    clock: () => now,
  });
  expect((await send(platform.url, `Bearer ${proofs.sign(request)}`)).status).toBe(401);
});

describe("The proof", () => {
  const proofs = createProofs(() => now);
  const start = (clock = () => now) =>
    startPlatform({ databaseUrl: postgres.getConnectionUri(), kinds: [], proofs, clock });
  const seconds = now.getTime() / 1000;

  // Without a module for the kind, a request that passed the proof is answered with 400.
  const PASSED = 400;

  it.each([
    [0, PASSED],
    [59_999, PASSED],
    [60_000, 401],
    [61_000, 401],
    [-5000, PASSED],
    [-6000, 401],
  ])("is judged %i ms after it was signed with %i", async (milliseconds, status) => {
    await using platform = await start(() => later(milliseconds));
    expect((await send(platform.url, `Bearer ${proofs.sign(request)}`)).status).toBe(status);
  });

  // [test:content-management/fr-014-changed#1]
  it("for an adjustment of 500 beads does not fit an amount of 5000, another player, key or method", async () => {
    await using platform = await start();
    const target = "/internal/v1/admin/players/0197f3b0-0000-7000-8000-000000000001/adjustments";
    const key = "0197f3c0-0000-7000-8000-000000000001";
    const signed = { method: "POST", path: target, key, body: adjust(500) };
    const authorization = `Bearer ${proofs.sign(signed)}`;
    const attempt = async (change: Partial<typeof signed>) => {
      const sent = { ...signed, ...change };
      const response = await fetch(platform.url + sent.path, {
        method: sent.method,
        headers: { authorization, "idempotency-key": sent.key },
        body: sent.body,
      });
      return response.status;
    };

    const entries = await count("admin_audit_entry");
    expect(await attempt({})).not.toBe(401);
    expect(await attempt({ body: adjust(5000) })).toBe(401);
    expect(await attempt({ path: target.replace("0001/", "0002/") })).toBe(401);
    expect(await attempt({ path: `${target}?force=yes` })).toBe(401);
    expect(await attempt({ key: "0197f3c0-0000-7000-8000-000000000002" })).toBe(401);
    expect(await attempt({ method: "PUT" })).toBe(401);
    expect(await count("admin_command")).toBe(0);
    expect(await count("admin_audit_entry")).toBe(entries);
  });

  it.each([
    ["another issuer", { iss: "web" }],
    ["another audience", { aud: "game-server" }],
    ["an unknown permission", { permissions: ["content.edit", "everything"] }],
    ["no administrator", { sub: undefined }],
    ["no name", { name: "" }],
    ["a life of 61 seconds", { exp: seconds + 61 }],
    ["an end before its start", { iat: seconds + 5, exp: seconds + 4 }],
    ["an unknown claim", { admin: true }],
  ])("is refused with %s", async (_, claims) => {
    await using platform = await start();
    expect((await send(platform.url, `Bearer ${proofs.sign(request)}`)).status).toBe(PASSED);
    const proof = proofs.sign(request, claims);
    expect((await send(platform.url, `Bearer ${proof}`)).status).toBe(401);
  });

  it("is refused if somebody else signed it, or if its header or form is another one", async () => {
    await using platform = await start();
    const { privateKey } = generateKeyPairSync("ed25519");
    const right = proofs.sign(request);
    const [, claims = "", signature = ""] = right.split(".");
    const unsigned = Buffer.from('{"alg":"none","kid":"cms-1"}').toString("base64url");
    const symmetric = `${Buffer.from('{"alg":"HS256","kid":"cms-1"}').toString("base64url")}.${claims}`;
    const mac = createHmac("sha256", proofs.setting).update(symmetric).digest("base64url");
    const proofsOfOthers = [
      `Bearer ${proofs.sign(request, {}, { signWith: privateKey })}`,
      `Bearer ${proofs.sign(request, {}, { header: { kid: "cms-2" } })}`,
      `Bearer ${proofs.sign(request, {}, { header: { alg: "none" } })}`,
      `Bearer ${proofs.sign(request, {}, { header: { jwk: {} } })}`,
      `Bearer ${unsigned}.${claims}.`,
      `Bearer ${unsigned}.${claims}.${signature}`,
      `Bearer ${symmetric}.${mac}`,
      `Bearer ${right}.`,
      `Bearer ${right}=`,
      `bearer ${right}`,
      right,
      "Bearer",
    ];
    for (const authorization of proofsOfOthers) {
      expect((await send(platform.url, authorization)).status, authorization).toBe(401);
    }
  });

  it("does not say what is wrong with it", async () => {
    await using platform = await start(() => later(61_000));
    const answers = await Promise.all(
      [undefined, `Bearer ${proofs.sign(request)}`].map(async (authorization) => {
        const response = await send(platform.url, authorization);
        const { code, message } = readError(await response.json());
        return { code, message };
      }),
    );
    expect(answers[0]).toEqual(answers[1]);
  });
});

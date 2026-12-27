import { randomUUID } from "node:crypto";

import {
  livenessSchema,
  type Readiness,
  readinessSchema,
  servingSchema,
} from "@knit-arcade/contracts";
import {
  getValkeyUrl,
  startPostgres,
  startProductionValkey,
  startValkey,
} from "@knit-arcade/test-services";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { startApi } from "./api-process.ts";
import { startHangingServer } from "./hanging-server.ts";
import { startProxy } from "./proxy.ts";

let postgres: Awaited<ReturnType<typeof startPostgres>>;
let valkey: Awaited<ReturnType<typeof startValkey>>;

beforeAll(async () => {
  [postgres, valkey] = await Promise.all([startPostgres(), startValkey()]);
});

afterAll(async () => {
  await Promise.all([postgres.stop(), valkey.stop()]);
});

async function readReadiness(url: string): Promise<{ status: number; body: Readiness }> {
  const response = await fetch(`${url}/health/ready`);
  return { status: response.status, body: readinessSchema.parse(await response.json()) };
}

// [test:engineering-foundation/fr-005#1]
it("is ready while both stores answer", async () => {
  await using api = await startApi(postgres.getConnectionUri(), getValkeyUrl(valkey));
  expect(await readReadiness(api.url)).toEqual({
    status: 200,
    body: { status: "ready", dependencies: { database: "up", valkey: "up" } },
  });
});

// [test:engineering-foundation/fr-005-unavailable#1]
describe("The readiness", () => {
  it("names a store that goes away", async () => {
    const temporary = await startValkey();
    await using api = await startApi(postgres.getConnectionUri(), getValkeyUrl(temporary));
    expect((await readReadiness(api.url)).status).toBe(200);
    await temporary.stop();
    expect(await readReadiness(api.url)).toEqual({
      status: 503,
      body: { status: "unavailable", dependencies: { database: "up", valkey: "down" } },
    });
  });

  it("recovers after connections went silent without being closed", async () => {
    const databaseUrl = new URL(postgres.getConnectionUri());
    const valkeyUrl = new URL(getValkeyUrl(valkey));
    await using databaseProxy = await startProxy(databaseUrl);
    await using valkeyProxy = await startProxy(valkeyUrl);
    databaseUrl.port = String(databaseProxy.port);
    valkeyUrl.port = String(valkeyProxy.port);
    await using api = await startApi(databaseUrl.href, valkeyUrl.href);
    expect((await readReadiness(api.url)).status).toBe(200);

    databaseProxy.silence();
    valkeyProxy.silence();
    // More questions than the pool has connections, so that none of them is left.
    const answers = await Promise.all(Array.from({ length: 12 }, () => readReadiness(api.url)));
    for (const { body } of answers) {
      expect(body.dependencies).toEqual({ database: "down", valkey: "down" });
    }
    databaseProxy.restore();
    valkeyProxy.restore();
    await vi.waitFor(async () => expect((await readReadiness(api.url)).status).toBe(200), {
      timeout: 45_000,
    });
  });
});

/** Starts the API without one of the stores, and lets the store appear afterwards. */
async function startBefore(store: "database" | "valkey") {
  const databaseUrl = new URL(postgres.getConnectionUri());
  const valkeyUrl = new URL(getValkeyUrl(valkey));
  const url = store === "database" ? databaseUrl : valkeyUrl;
  const target = new URL(url);
  // The port is known then, and nobody listens there.
  const port = await findFreePort(target);
  url.hostname = "127.0.0.1";
  url.port = String(port);
  await using api = await startApi(databaseUrl.href, valkeyUrl.href);
  const before = await readReadiness(api.url);
  await using proxy = await startProxy(target, port);
  await vi.waitFor(async () => expect((await readReadiness(api.url)).status).toBe(200), {
    timeout: 20_000,
  });
  return { before, exitCode: api.process.exitCode, isUsed: proxy.lastSent() !== undefined };
}

async function findFreePort(target: URL): Promise<number> {
  await using proxy = await startProxy(target);
  return proxy.port;
}

// [test:production-infrastructure/fr-008-dependencies#1]
it("becomes ready without help if the database appears after the start", async () => {
  const { before, exitCode, isUsed } = await startBefore("database");
  expect(before.status).toBe(503);
  expect(before.body.dependencies).toEqual({ database: "down", valkey: "up" });
  expect(exitCode).toBeNull();
  expect(isUsed).toBe(true);
});

// [test:production-infrastructure/fr-013-start#1]
it("becomes ready without help if the ephemeral store appears after the start", async () => {
  const { before, exitCode, isUsed } = await startBefore("valkey");
  expect(before.status).toBe(503);
  expect(before.body.dependencies).toEqual({ database: "up", valkey: "down" });
  expect(exitCode).toBeNull();
  expect(isUsed).toBe(true);
});

async function ask(container: typeof valkey, ...words: string[]): Promise<string> {
  return (await container.exec(words)).output.trim();
}

// [test:production-infrastructure/fr-013#1]
it("becomes ready again after the store of production lost everything", async () => {
  const password = randomUUID();
  const query = (sql: string) =>
    ask(
      postgres,
      "psql",
      `--username=${postgres.getUsername()}`,
      "-Atc",
      sql,
      postgres.getDatabase(),
    );
  const first = await startProductionValkey(password);
  const withoutPassword = ["env", "-u", "VALKEYCLI_AUTH", "valkey-cli", "PING"];
  expect(await ask(first, ...withoutPassword)).toContain("NOAUTH");
  const limits = await ask(first, "valkey-cli", "CONFIG", "GET", "maxmemory*");
  expect(limits).toContain(`maxmemory\n${96 * 1024 ** 2}`);
  expect(limits).toContain("maxmemory-policy\nallkeys-lru");
  await ask(first, "valkey-cli", "SET", "cached", "value");
  await query("create table kept as select 42 as answer");

  const address = new URL(getValkeyUrl(first));
  const port = await findFreePort(address);
  const firstProxy = await startProxy(address, port);
  await using api = await startApi(
    postgres.getConnectionUri(),
    `redis://:${password}@127.0.0.1:${port}`,
  );
  expect((await readReadiness(api.url)).status).toBe(200);
  await first.stop();
  await firstProxy[Symbol.asyncDispose]();
  expect((await readReadiness(api.url)).body.dependencies["valkey"]).toBe("down");

  // Production keeps nothing on disk, so the store returns empty.
  const second = await startProductionValkey(password);
  const secondProxy = await startProxy(new URL(getValkeyUrl(second)), port);
  await vi.waitFor(async () => expect((await readReadiness(api.url)).status).toBe(200), {
    timeout: 20_000,
  });
  expect(await ask(second, "valkey-cli", "DBSIZE")).toBe("0");
  expect(await query("select answer from kept")).toBe("42");
  await secondProxy[Symbol.asyncDispose]();
  await second.stop();
});

async function readServing(databaseUrl: string, valkeyUrl: string) {
  await using api = await startApi(databaseUrl, valkeyUrl);
  const response = await fetch(`${api.url}/health/serving`);
  return { status: response.status, body: servingSchema.parse(await response.json()) };
}

it("serves without the ephemeral store, and not without the database", async () => {
  const nowhere = "127.0.0.1:1";
  expect(await readServing(postgres.getConnectionUri(), `redis://${nowhere}`)).toEqual({
    status: 200,
    body: { status: "serving", dependencies: { database: "up" } },
  });
  expect(await readServing(`postgres://knit@${nowhere}/knit`, getValkeyUrl(valkey))).toEqual({
    status: 503,
    body: { status: "unavailable", dependencies: { database: "down" } },
  });
});

// [test:engineering-foundation/fr-005-hanging#1]
it("answers within 3 seconds although both stores hang", async () => {
  await using hanging = await startHangingServer();
  const address = `127.0.0.1:${hanging.port}`;
  await using api = await startApi(`postgres://knit:knit@${address}/knit`, `redis://${address}`);
  const startedAt = performance.now();
  expect(await readReadiness(api.url)).toEqual({
    status: 503,
    body: { status: "unavailable", dependencies: { database: "down", valkey: "down" } },
  });
  expect(performance.now() - startedAt).toBeLessThan(3000);
});

// [test:engineering-foundation/fr-004#1]
it("is alive although no store can be reached", async () => {
  await using api = await startApi("postgres://knit:knit@127.0.0.1:1/knit", "redis://127.0.0.1:1");
  const response = await fetch(`${api.url}/health/live`);
  expect(response.status).toBe(200);
  expect(livenessSchema.parse(await response.json())).toEqual({ status: "alive" });
});

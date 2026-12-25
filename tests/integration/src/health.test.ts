import { livenessSchema, type Readiness, readinessSchema } from "@knit-arcade/contracts";
import { getValkeyUrl, startPostgres, startValkey } from "@knit-arcade/test-services";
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
    expect((await readReadiness(api.url)).body.dependencies).toEqual({
      database: "down",
      valkey: "down",
    });
    await vi.waitFor(async () => expect((await readReadiness(api.url)).status).toBe(200), {
      timeout: 20_000,
    });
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

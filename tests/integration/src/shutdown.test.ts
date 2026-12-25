import { getValkeyUrl, startPostgres, startValkey } from "@knit-arcade/test-services";
import { expect, it } from "vitest";

import { startApi } from "./api-process.ts";
import { startHangingServer } from "./hanging-server.ts";

// [test:engineering-foundation/fr-006#1]
it("answers the request in progress, takes no new ones and exits successfully", async () => {
  // The hanging database keeps the request open while the signal arrives.
  await using hanging = await startHangingServer();
  await using api = await startApi(
    `postgres://knit:knit@127.0.0.1:${hanging.port}/knit`,
    "redis://127.0.0.1:1",
  );

  const startedAt = performance.now();
  const inProgress = fetch(`${api.url}/health/ready`);
  // The API connects to the database for the first request, and not before.
  await hanging.connected;
  const stopping = api.waitForLog("shutting down");
  api.process.kill("SIGTERM");
  await stopping;
  await expect(fetch(`${api.url}/health/live`)).rejects.toThrow("fetch failed");

  expect((await inProgress).status).toBe(503);
  expect(await api.exited).toBe(0);
  expect(performance.now() - startedAt).toBeLessThan(10_000);
});

it("closes its connections to real stores", async () => {
  const [postgres, valkey] = await Promise.all([startPostgres(), startValkey()]);
  await using api = await startApi(postgres.getConnectionUri(), getValkeyUrl(valkey));
  expect((await fetch(`${api.url}/health/ready`)).status).toBe(200);
  api.process.kill("SIGTERM");
  expect(await api.exited).toBe(0);
  await Promise.all([postgres.stop(), valkey.stop()]);
});

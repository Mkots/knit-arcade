import { getValkeyUrl, startPostgres, startValkey } from "@knit-arcade/test-services";
import { expect, it } from "vitest";

import { startApi } from "./api-process.ts";
import { startProxy } from "./proxy.ts";

/** The message of the PostgreSQL protocol that ends a connection in an orderly way. */
const TERMINATE = Buffer.from([0x58, 0, 0, 0, 4]);

// [test:engineering-foundation/fr-006#1]
it("answers the request in progress, takes no new ones, closes its connections and exits", async () => {
  const [postgres, valkey] = await Promise.all([startPostgres(), startValkey()]);
  const databaseUrl = new URL(postgres.getConnectionUri());
  await using proxy = await startProxy(databaseUrl);
  databaseUrl.hostname = "127.0.0.1";
  databaseUrl.port = String(proxy.port);
  await using api = await startApi(databaseUrl.href, getValkeyUrl(valkey));
  expect((await fetch(`${api.url}/health/ready`)).status).toBe(200);

  // The query of this request does not reach the database before the signal.
  const isWaiting = proxy.hold("select 1");
  const inProgress = fetch(`${api.url}/health/ready`);
  await isWaiting;
  const stopping = api.waitForLog("shutting down");
  api.process.kill("SIGTERM");
  await stopping;
  await expect(fetch(`${api.url}/health/live`)).rejects.toThrow("fetch failed");

  proxy.release();
  expect((await inProgress).status).toBe(200);
  expect(await api.exited).toBe(0);
  expect(proxy.lastSent()).toEqual(TERMINATE);
  await Promise.all([postgres.stop(), valkey.stop()]);
});

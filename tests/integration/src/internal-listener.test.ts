import { errorEnvelopeSchema } from "@knit-arcade/contracts";
import { getValkeyUrl, startPostgres, startValkey } from "@knit-arcade/test-services";
import { expect, it } from "vitest";

import { startApi } from "./api-process.ts";

const REPORT = "/internal/v1/game-sessions/0199d2b0-7c1e-7a30-8a51-3f0c2b9e4d10/start";

it("listens for other processes on an address of its own, and hides their paths from the public", async () => {
  const [postgres, valkey] = await Promise.all([startPostgres(), startValkey()]);
  await using api = await startApi(postgres.getConnectionUri(), getValkeyUrl(valkey));
  expect(api.internalUrl).not.toBe(api.url);

  const response = await fetch(`${api.url}${REPORT}`, { method: "POST", body: "{}" });
  expect(response.status).toBe(404);
  const { error } = errorEnvelopeSchema.parse(await response.json());
  expect(error.code).toBe("not_found");

  // The internal one answers in the same form, and knows nothing of the public paths.
  const internal = await fetch(`${api.internalUrl}/health/live`);
  expect(internal.status).toBe(404);
  expect(errorEnvelopeSchema.parse(await internal.json()).error.requestId).toBe(
    internal.headers.get("x-request-id"),
  );
  expect((await fetch(`${api.url}/health/live`)).status).toBe(200);

  api.process.kill("SIGTERM");
  expect(await api.exited).toBe(0);
  await expect(fetch(`${api.internalUrl}/health/live`)).rejects.toThrow("fetch failed");
  await Promise.all([postgres.stop(), valkey.stop()]);
});

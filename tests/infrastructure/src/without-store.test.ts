import type { Release } from "@knit-arcade/operations";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startServer, type Server } from "./pier/server.ts";
import {
  API,
  createOperator,
  createRelease,
  findImages,
  POSTGRES,
  provideStacks,
  summarize,
} from "./platform.ts";
import { buildStandIn } from "./stand-ins.ts";

const VALKEY = "pier-knit-arcade-data-valkey-1";

describe("A deployment without a store", () => {
  let server: Server;
  let operator: ReturnType<typeof createOperator>;
  let serving: Release;

  beforeAll(async () => {
    server = await startServer({ images: await findImages("placeholder.yaml", "data.yaml") });
    operator = createOperator(server);
    const [api] = await Promise.all([
      buildStandIn(server, { image: "api:serving" }),
      provideStacks(server, { "knit-arcade-data": "running", "knit-arcade-errors": "credentials" }),
    ]);
    serving = createRelease("v1.6.0", { api });
    await operator.prepare(serving, ["api"]);
  });
  afterAll(() => server[Symbol.asyncDispose]());

  const waitForHealth = (container: string) =>
    expect.poll(() => operator.readHealth(container), { timeout: 120_000 }).toBe("healthy");
  /** What an address of the API answers on the server. */
  const ask = (path: string) => {
    const options = ["-s", "--max-time", "10", "-o", "/dev/null", "-w", "%{http_code}"];
    return server.run(["curl", ...options, `http://127.0.0.1:18082${path}`]);
  };
  /** Runs something while a store is down, and waits until the platform is as before. */
  const runWithout = async (container: string, action: () => Promise<void>) => {
    await server.run(["docker", "stop", container]);
    try {
      await action();
    } finally {
      await server.run(["docker", "start", container]);
      await waitForHealth(container);
    }
    await waitForHealth(API);
  };

  // [test:platform-quality/fr-022#1]
  it("releases, returns and restarts the API while the ephemeral store is down", async () => {
    expect(await ask("/health/ready")).toBe("200");
    const api = await buildStandIn(server, { image: "api:next" });
    await runWithout(VALKEY, async () => {
      const next = createRelease("v1.7.0", { api });
      expect(summarize(await operator.start(next, ["api"]))).toEqual(["api deployed"]);
      expect([await operator.readImage(API), await operator.readHealth(API)]).toEqual([
        "api:next",
        "healthy",
      ]);

      expect(summarize(await operator.start(serving, ["api"]))).toEqual(["api deployed"]);
      expect([await operator.readImage(API), await operator.readHealth(API)]).toEqual([
        "api:serving",
        "healthy",
      ]);

      const before = await operator.readStart(API);
      await server.run(["docker", "restart", API]);
      await waitForHealth(API);
      expect(await operator.readStart(API)).not.toBe(before);

      // The readiness goes on naming what is missing.
      expect([await ask("/health/serving"), await ask("/health/ready")]).toEqual(["200", "503"]);
    });
    expect(await ask("/health/ready")).toBe("200");
  });

  // [test:platform-quality/fr-022-database#1]
  it("does not release the API while the database is down, and keeps the one before", async () => {
    const api = await buildStandIn(server, { image: "api:late" });
    await runWithout(POSTGRES, async () => {
      const late = createRelease("v1.8.0", { api });
      const [deployment] = await operator.start(late, ["api"]);
      expect(deployment?.result).not.toBe("deployed");
      expect(deployment?.reason).toContain("v1.8.0");
      expect(await operator.readImage(API)).toBe("api:serving");
      expect(await ask("/health/serving")).toBe("503");
    });
    expect(await ask("/health/serving")).toBe("200");
    expect(await operator.readImage(API)).toBe("api:serving");
  });
});

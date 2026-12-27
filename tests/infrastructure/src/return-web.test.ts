import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startServer, type Server } from "./pier/server.ts";
import {
  createOperator,
  createRelease,
  findImages,
  provideStacks,
  summarize,
  WEB,
} from "./platform.ts";
import { buildStandIn } from "./stand-ins.ts";

describe("A release of the web application that fails", () => {
  let server: Server;
  let operator: ReturnType<typeof createOperator>;

  beforeAll(async () => {
    server = await startServer({ images: await findImages("placeholder.yaml", "data.yaml") });
    operator = createOperator(server);
    const [web] = await Promise.all([
      buildStandIn(server, { image: "web:2" }),
      buildStandIn(server, { image: "web:sick", healthy: false }),
      provideStacks(server, {
        "knit-arcade-data": "credentials",
        "knit-arcade-errors": "credentials",
      }),
    ]);
    await operator.prepare(createRelease("v1.1.0", { web }), ["web"]);
  });
  afterAll(() => server[Symbol.asyncDispose]());

  // [test:production-infrastructure/fr-027#1]
  it("brings back the tag before if the new one never becomes healthy", async () => {
    const [deployment] = await operator.start(
      createRelease("v1.3.1", { api: "api:1", web: "web:sick" }),
      ["web"],
    );
    expect(deployment).toMatchObject({ application: "web", result: "returned" });
    expect(deployment?.reason).toContain("is unhealthy");
    expect(await operator.readImage(WEB)).toBe("web:2");
    expect(await operator.inspect(WEB, "{{.State.Health.Status}}")).toBe("healthy");
    expect(await operator.readTag("knit-arcade-web")).toBe("deploy/v1.1.0");
  });

  // [test:production-infrastructure/fr-027-registry#1]
  it("never stops the running release if the registry does not answer", async () => {
    const started = await operator.readStart(WEB);
    const web = `127.0.0.1:9/web@sha256:${"0".repeat(64)}`;
    const release = createRelease("v1.4.0", { api: "api:1", web });
    expect(summarize(await operator.start(release, ["web"]))).toEqual(["web returned"]);
    expect(await operator.readStart(WEB)).toBe(started);
  });
});

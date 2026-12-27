import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startServer, type Server } from "./pier/server.ts";
import {
  API,
  createOperator,
  createRelease,
  findImages,
  provideStacks,
  runWithoutTag,
  summarize,
  WEB,
} from "./platform.ts";
import { buildStandIn } from "./stand-ins.ts";

describe("A release of the API that fails", () => {
  let server: Server;
  let operator: ReturnType<typeof createOperator>;

  beforeAll(async () => {
    server = await startServer({ images: await findImages("placeholder.yaml", "data.yaml") });
    operator = createOperator(server);
    const [api] = await Promise.all([
      buildStandIn(server, {
        image: "api:1",
        // Runs again when this release returns, as the real migrations do.
        sql: `create table if not exists player (name text);
          insert into player select 'Ada' where not exists (select from player)`,
      }),
      provideStacks(server, { "knit-arcade-data": "running", "knit-arcade-errors": "credentials" }),
      buildStandIn(server, { image: "web:2" }).then((image) => runWithoutTag(server, image)),
    ]);
    await operator.prepare(createRelease("v1.0.0", { api }), ["api"]);
  });
  afterAll(() => server[Symbol.asyncDispose]());

  // [test:production-infrastructure/fr-012-failure#1]
  it("keeps the API of the release before if a migration fails halfway", async () => {
    const started = await operator.readStart(API);
    const api = await buildStandIn(server, {
      image: "api:broken",
      sql: "delete from player; alter table player add column level int; select missing",
    });
    const [deployment, next] = await operator.start(createRelease("v1.2.0", { api, web: "web:3" }));

    expect(deployment).toMatchObject({ application: "api", result: "returned" });
    expect(deployment?.reason).toContain('column "missing" does not exist');
    expect(next).toBeUndefined();
    expect([await operator.readImage(API), await operator.readImage(WEB)]).toEqual([
      "api:1",
      "web:2",
    ]);
    expect(await operator.readStart(API)).toBe(started);
    expect(await operator.query("select * from player")).toBe("Ada");
  });

  // [test:production-infrastructure/fr-027-schema#1]
  it("brings back the API of the release before on the newer schema", async () => {
    const api = await buildStandIn(server, {
      image: "api:sick",
      sql: "alter table player add column if not exists level int",
      healthy: false,
    });
    const deployments = await operator.start(createRelease("v1.3.0", { api, web: "web:2" }));

    expect(summarize(deployments)).toEqual(["api returned"]);
    expect(await operator.readImage(API)).toBe("api:1");
    expect(await operator.inspect(API, "{{.State.Health.Status}}")).toBe("healthy");
    expect(await operator.query("select name, level is null from player")).toBe("Ada|t");
  });
});

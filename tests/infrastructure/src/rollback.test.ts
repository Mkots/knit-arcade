import type { Release } from "@knit-arcade/operations";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { startServer, type Server } from "./pier/server.ts";
import {
  API,
  createOperator,
  createRelease,
  findImages,
  provideStacks,
  summarize,
  WEB,
} from "./platform.ts";
import { buildStandIn } from "./stand-ins.ts";

describe("A server with releases", () => {
  let server: Server;
  let operator: ReturnType<typeof createOperator>;
  let first: Release;

  beforeAll(async () => {
    server = await startServer({ images: await findImages("placeholder.yaml", "data.yaml") });
    operator = createOperator(server);
    const [api, web] = await Promise.all([
      buildStandIn(server, { image: "api:1" }),
      buildStandIn(server, { image: "web:1" }),
      buildStandIn(server, { image: "api:2" }),
      buildStandIn(server, { image: "web:2" }),
      buildStandIn(server, { image: "web:3" }),
      provideStacks(server, { "knit-arcade-data": "running", "knit-arcade-errors": "credentials" }),
    ]);
    first = createRelease("v1.0.0", { api, web });
    await operator.prepare(first, ["api", "web"]);
  });
  afterAll(() => server[Symbol.asyncDispose]());

  // [test:production-infrastructure/fr-041-missing#1]
  it("never stops the running release if its tag cannot be read", async () => {
    const started = await operator.readStart(WEB);
    const release = createRelease("v9.9.9", { api: "api:1", web: "web:1" });
    const [deployment] = await operator.deployTag(release, ["web"]);
    expect(deployment).toMatchObject({ application: "web", result: "returned" });
    expect(deployment?.reason).toContain("refs/tags/deploy/v9.9.9");
    expect(await operator.readStart(WEB)).toBe(started);
  });

  it("replaces a container that has an old credential", async () => {
    const release = createRelease("v1.1.0", { api: "api:1", web: "web:2" });
    expect(summarize(await operator.start(release, ["web"]))).toEqual(["web deployed"]);
    // As after a rotation that was interrupted: Pier has the new value everywhere, and the container does not.
    const value = "0".repeat(32);
    for (const name of ["knit-arcade-errors", "knit-arcade-web"]) {
      /* oxlint-disable eslint/no-await-in-loop -- in the order of a rotation */
      const id = (await server.pier.findStack(name))?.id ?? "";
      const present = await server.pier.readEnvironment(id);
      await server.pier.writeEnvironment(id, { ...present, ERRORS_WEB_KEY: value });
      /* oxlint-enable eslint/no-await-in-loop */
    }
    expect(await operator.inspect(WEB, "{{json .Config.Env}}")).not.toContain(value);
    expect(summarize(await operator.start(release, ["web"]))).toEqual(["web deployed"]);
    expect(await operator.inspect(WEB, "{{json .Config.Env}}")).toContain(value);
    // Only as a part of the address that the definition names.
    expect(await operator.inspect(WEB, "{{json .Config.Env}}")).not.toContain("ERRORS_WEB_KEY");
  });

  // [test:production-infrastructure/fr-029-interrupted#1]
  it("is completed by the same deployment after it stopped between two applications", async () => {
    const release = createRelease("v1.5.0", {
      api: await buildStandIn(server, { image: "api:2" }),
      web: await buildStandIn(server, { image: "web:3" }),
    });
    await operator.start(release, ["api"]);
    expect([await operator.readImage(API), await operator.readImage(WEB)]).toEqual([
      "api:2",
      "web:2",
    ]);

    const started = await operator.readStart(API);
    expect(summarize(await operator.start(release))).toEqual(["api deployed", "web deployed"]);
    expect([await operator.readImage(API), await operator.readImage(WEB)]).toEqual([
      "api:2",
      "web:3",
    ]);
    expect(await operator.readStart(API)).toBe(started);
  });

  // [test:production-infrastructure/fr-028#1]
  it("returns one application to an earlier release", async () => {
    expect(summarize(await operator.start(first, ["web"]))).toEqual(["web deployed"]);
    expect([await operator.readImage(API), await operator.readImage(WEB)]).toEqual([
      "api:2",
      "web:1",
    ]);
  });

  // [test:production-infrastructure/fr-041#1]
  it("can be started in the panel for each tag, with the same images", async () => {
    const id = await operator.readId("knit-arcade-web");
    const { tags } = z
      .object({ tags: z.array(z.string()) })
      .parse(await server.request("GET", `/resources/${id}/git/tags`));
    expect(tags).toEqual(expect.arrayContaining(["deploy/v1.0.0", "deploy/v1.1.0"]));
    const started = await operator.readStart(API);

    const body = JSON.stringify({ tag: "deploy/v1.1.0" });
    await server.request("POST", `/resources/${id}/deploy`, { body });
    await expect
      .poll(() => operator.readTag("knit-arcade-web"), { timeout: 60_000 })
      .toBe("deploy/v1.1.0");
    expect(await operator.readImage(WEB)).toBe("web:2");
    expect(await operator.readStart(API)).toBe(started);
    const [latest] = z
      .array(z.object({ branch: z.string(), ref_type: z.string(), status: z.string() }))
      .parse(await server.request("GET", `/resources/${id}/deployments`));
    expect(latest).toMatchObject({ branch: "deploy/v1.1.0", ref_type: "tag" });
  });
});

import { createHmac } from "node:crypto";

import { deploy, type Release } from "@knit-arcade/operations";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { startServer, type Server } from "./pier/server.ts";
import {
  API,
  COMMIT,
  createOperator,
  createRelease,
  findAllImages,
  POSTGRES,
  provision,
  runWithoutTag,
  summarize,
  WEB,
} from "./platform.ts";
import { buildStandIn } from "./stand-ins.ts";

describe("A deployment", () => {
  let server: Server;
  let operator: ReturnType<typeof createOperator>;
  let first: Release;
  const masked = new Set<string>();

  beforeAll(async () => {
    server = await startServer({ images: await findAllImages() });
    operator = createOperator(server, (value) => void masked.add(value));
    const [api, web] = await Promise.all([
      buildStandIn(server, {
        image: "api:1",
        sql: "create table if not exists player (name text)",
      }),
      buildStandIn(server, { image: "web:1" }),
      buildStandIn(server, { image: "web:2" }),
      provision(server),
    ]);
    first = createRelease("v1.0.0", { api, web });
  });
  afterAll(() => server[Symbol.asyncDispose]());

  // [test:production-infrastructure/fr-005#1]
  it("stops before a change if a credential is empty, and names each one", async () => {
    const stack = await server.pier.findStack("knit-arcade-data");
    if (stack === undefined) throw new Error("There is no stack with the data");
    const environment = await server.pier.readEnvironment(stack.id);
    await server.pier.writeEnvironment(stack.id, {
      ...environment,
      POSTGRES_API_PASSWORD: "",
      VALKEY_PASSWORD: "",
    });
    try {
      const refused = await operator.start(first).catch((error: unknown) => String(error));
      expect(refused).toContain("POSTGRES_API_PASSWORD of knit-arcade-data");
      expect(refused).toContain("VALKEY_PASSWORD of knit-arcade-data");
      for (const value of Object.values(environment)) expect(refused).not.toContain(value);
      expect(await server.pier.findStack("knit-arcade-migrations")).toBeUndefined();
      expect(await server.pier.findStack("knit-arcade-api")).toBeUndefined();
    } finally {
      await server.pier.writeEnvironment(stack.id, environment);
    }
  });

  // [test:production-infrastructure/fr-029#1]
  it("takes over a stack without a tag, and leaves a record of each application", async () => {
    await runWithoutTag(server, "web:1");
    const id = await operator.readId("knit-arcade-web");

    const before = Date.now();
    const deployments = await operator.start(first);
    expect(deployments).toEqual([
      expect.objectContaining({
        application: "api",
        version: "v1.0.0",
        commit: COMMIT,
        image: "api:1",
        result: "deployed",
      }),
      expect.objectContaining({ application: "web", image: "web:1", result: "deployed" }),
    ]);
    expect(await operator.readId("knit-arcade-web")).toBe(id);
    expect(await operator.readTag("knit-arcade-web")).toBe("deploy/v1.0.0");
    for (const { time } of deployments) expect(Date.parse(time)).toBeGreaterThanOrEqual(before);

    const api = await server.pier.findStack("knit-arcade-api");
    const secrets = Object.values(await server.pier.readEnvironment(api?.id ?? ""));
    expect(secrets.length).toBeGreaterThan(2);
    // GitHub hides each of them in everything that is printed later.
    expect([...masked]).toEqual(expect.arrayContaining(secrets));
  });

  it.each(["knit-arcade.win", "api.knit-arcade.win"])("leads %s to its service", async (name) => {
    const options = ["-sk", "--max-time", "5", "-o", "/dev/null", "-w", "%{http_code}"];
    const visit = () =>
      server.run(["curl", ...options, "--resolve", `${name}:443:127.0.0.1`, `https://${name}/`]);
    await expect.poll(visit, { timeout: 30_000 }).toBe("200");
  });

  // [test:production-infrastructure/fr-012#1]
  it("migrates before the API starts, with the role for migrations", async () => {
    const owner = await operator.query(
      "select tableowner from pg_tables where tablename = 'player'",
    );
    expect(owner).toBe("knit_migrations");
    const format = "{{.State.ExitCode}} {{.State.FinishedAt}}";
    const migrated = await operator.inspect("pier-knit-arcade-migrations-migrate-1", format);
    const [code, end = ""] = migrated.split(" ");
    expect(code).toBe("0");
    expect(Date.parse(end)).toBeLessThanOrEqual(Date.parse(await operator.readStart(API)));
  });

  it("restarts nothing when it is repeated", async () => {
    const started = [await operator.readStart(API), await operator.readStart(WEB)];
    expect(summarize(await operator.start(first))).toEqual(["api deployed", "web deployed"]);
    expect([await operator.readStart(API), await operator.readStart(WEB)]).toEqual(started);
  });

  // [test:production-infrastructure/fr-041-push#1]
  it("does not start because a tag was pushed", async () => {
    const id = await operator.readId("knit-arcade-web");
    const source = await server.request("GET", `/resources/${id}/git`);
    const { webhook_secret: secret } = z.object({ webhook_secret: z.string() }).parse(source);
    const body = JSON.stringify({
      ref: "refs/tags/deploy/v1.0.0",
      after: "1".repeat(40),
      repository: { html_url: "file:///srv/definitions" },
    });
    const signature = createHmac("sha256", secret).update(body).digest("hex");
    const headers = { "x-github-event": "push", "x-hub-signature-256": `sha256=${signature}` };
    const list = () => server.request("GET", `/resources/${id}/deployments`);
    const before = await list();
    // Pier accepts the push, finds the application, and leaves it alone.
    expect(await server.request("POST", "/webhooks/github", { body, headers })).toMatchObject({
      started: [],
      skipped: [{ id, reason: "auto_deploy disabled" }],
    });
    expect(await list()).toEqual(before);
  });

  // [test:production-infrastructure/fr-023#1]
  it("replaces one application and restarts no other one", async () => {
    const others = [API, POSTGRES, "pier-knit-arcade-static-caddy-1"];
    const before = await Promise.all(others.map(operator.readStart));
    const web = await buildStandIn(server, { image: "web:2" });

    const release = createRelease("v1.1.0", { api: "api:1", web });
    expect(summarize(await operator.start(release))).toEqual(["api deployed", "web deployed"]);
    expect(await operator.readImage(WEB)).toBe("web:2");
    expect(await Promise.all(others.map(operator.readStart))).toEqual(before);
  });

  // [test:production-infrastructure/fr-005-token#1]
  it("stops with a token that is not valid, and leaves the running release alone", async () => {
    const started = [await operator.readStart(API), await operator.readStart(WEB)];
    const pier = server.connect("wrong");
    const refused = deploy({ pier, release: first, applications: ["api"], mask: () => {} });
    await expect(refused).rejects.toThrow("Pier refused the token");
    expect([await operator.readStart(API), await operator.readStart(WEB)]).toEqual(started);
  });
});

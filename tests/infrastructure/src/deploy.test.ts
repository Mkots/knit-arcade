import { createHmac } from "node:crypto";

import {
  type ApplicationName,
  bootstrap,
  deploy,
  insertImage,
  readDefinition,
  type Release,
  updateStack,
} from "@knit-arcade/operations";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { startServer, type Server } from "./pier/server.ts";
import { buildStandIn, publishTag } from "./stand-ins.ts";

const API = "pier-knit-arcade-api-api-1";
const WEB = "pier-knit-arcade-web-web-1";
const POSTGRES = "pier-knit-arcade-data-postgres-1";
const VALKEY = "pier-knit-arcade-data-valkey-1";
const COMMIT = "0".repeat(40);
const REPOSITORY = "file:///srv/definitions";

/** A release whose static applications are not deployed here. */
function createRelease(version: string, images: { api: string; web: string }): Release {
  const entry = (image: string) => ({ commit: COMMIT, image });
  const unused = entry("unused");
  return {
    version,
    commit: COMMIT,
    applications: {
      api: entry(images.api),
      web: entry(images.web),
      sandbox: unused,
      ui: unused,
      jobs: unused,
    },
  };
}

describe("A deployment", () => {
  let server: Server;
  let first: Release;
  const masked = new Set<string>();

  beforeAll(async () => {
    server = await startServer();
    await bootstrap({
      pier: server.pier,
      resolve: async () => ["192.0.2.1"],
      mask: () => {},
      report: () => {},
    });
    first = createRelease("v1.0.0", {
      api: await buildStandIn(server, {
        image: "api:1",
        // Runs again when this release returns, as the real migrations do.
        sql: `create table if not exists player (name text);
          insert into player select 'Ada' where not exists (select from player)`,
      }),
      web: await buildStandIn(server, { image: "web:1" }),
    });
  });
  afterAll(() => server[Symbol.asyncDispose]());

  const inspect = (container: string, format: string) =>
    server.run(["docker", "inspect", "--format", format, container]);
  const readImage = (container: string) => inspect(container, "{{.Config.Image}}");
  const readStart = (container: string) => inspect(container, "{{.State.StartedAt}}");
  const readHealth = () => inspect(API, "{{.State.Health.Status}}");
  const waitForHealth = () => expect.poll(readHealth, { timeout: 120_000 }).toBe("healthy");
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
      await expect
        .poll(() => inspect(container, "{{.State.Health.Status}}"), { timeout: 120_000 })
        .toBe("healthy");
    }
    await waitForHealth();
  };
  const query = (sql: string) => {
    const client = ["psql", "-U", "postgres", "-d", "knit_arcade", "-tAc", sql];
    return server.run(["docker", "exec", POSTGRES, ...client]);
  };
  const deployTag = (release: Release, applications: readonly ApplicationName[]) =>
    deploy({
      pier: server.pier,
      release,
      applications,
      repository: REPOSITORY,
      mask: (value) => void masked.add(value),
    });
  const start = async (
    release: Release,
    applications: readonly ApplicationName[] = ["api", "web"],
  ) => {
    await publishTag(server, release);
    return deployTag(release, applications);
  };
  const readId = async (name: string) => (await server.pier.findStack(name))?.id ?? "";
  const readTag = async (name: string) =>
    (await server.pier.readSource(await readId(name))).last_deployed_tag;
  const summarize = (deployments: Awaited<ReturnType<typeof start>>) =>
    deployments.map(({ application, result }) => `${application} ${result}`);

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
      const refused = await start(first).catch((error: unknown) => String(error));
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
    // As production was before the applications came from tags.
    await server.pier.createStack("knit-arcade-web", await readDefinition("placeholder.yaml"));
    const readState = async () => (await server.pier.findStack("knit-arcade-web"))?.status;
    await expect.poll(readState, { timeout: 30_000 }).toBe("running");
    const definition = insertImage(await readDefinition("web.yaml"), "web:1");
    const update = await updateStack(server.pier, "knit-arcade-web", definition);
    expect(update).toEqual({ status: "updated" });
    const id = await readId("knit-arcade-web");

    const sick = await buildStandIn(server, { image: "web:sick", healthy: false });
    const failed = await start(createRelease("v0.9.0", { api: "unused", web: sick }), ["web"]);
    expect(summarize(failed)).toEqual(["web returned"]);
    expect(await readImage(WEB)).toBe("web:1");
    expect(await readTag("knit-arcade-web")).toBeNull();

    const before = Date.now();
    const deployments = await start(first);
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
    expect(await readId("knit-arcade-web")).toBe(id);
    expect(await readTag("knit-arcade-web")).toBe("deploy/v1.0.0");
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
    const owner = await query("select tableowner from pg_tables where tablename = 'player'");
    expect(owner).toBe("knit_migrations");
    const format = "{{.State.ExitCode}} {{.State.FinishedAt}}";
    const migrated = await inspect("pier-knit-arcade-migrations-migrate-1", format);
    const [code, end = ""] = migrated.split(" ");
    expect(code).toBe("0");
    expect(Date.parse(end)).toBeLessThanOrEqual(Date.parse(await readStart(API)));
  });

  it("restarts nothing when it is repeated", async () => {
    const started = [await readStart(API), await readStart(WEB)];
    expect(summarize(await start(first))).toEqual(["api deployed", "web deployed"]);
    expect([await readStart(API), await readStart(WEB)]).toEqual(started);
  });

  // [test:production-infrastructure/fr-041-push#1]
  it("does not start because a tag was pushed", async () => {
    const id = await readId("knit-arcade-web");
    const source = await server.request("GET", `/resources/${id}/git`);
    const { webhook_secret: secret } = z.object({ webhook_secret: z.string() }).parse(source);
    const body = JSON.stringify({
      ref: "refs/tags/deploy/v1.0.0",
      after: "1".repeat(40),
      repository: { html_url: REPOSITORY },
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

  // [test:production-infrastructure/fr-041-missing#1]
  it("never stops the running release if its tag cannot be read", async () => {
    const started = await readStart(WEB);
    const release = createRelease("v9.9.9", { api: "api:1", web: "web:1" });
    const [deployment] = await deployTag(release, ["web"]);
    expect(deployment).toMatchObject({ application: "web", result: "returned" });
    expect(deployment?.reason).toContain("refs/tags/deploy/v9.9.9");
    expect(await readStart(WEB)).toBe(started);
  });

  // [test:production-infrastructure/fr-023#1]
  it("replaces one application and restarts no other one", async () => {
    const others = [API, POSTGRES, "pier-knit-arcade-static-caddy-1"];
    const before = await Promise.all(others.map(readStart));
    const web = await buildStandIn(server, { image: "web:2" });

    const release = createRelease("v1.1.0", { api: "api:1", web });
    expect(summarize(await start(release))).toEqual(["api deployed", "web deployed"]);
    expect(await readImage(WEB)).toBe("web:2");
    expect(await Promise.all(others.map(readStart))).toEqual(before);
  });

  // [test:production-infrastructure/fr-012-failure#1]
  it("keeps the API of the release before if a migration fails halfway", async () => {
    const started = await readStart(API);
    const api = await buildStandIn(server, {
      image: "api:broken",
      sql: "delete from player; alter table player add column level int; select missing",
    });
    const [deployment, next] = await start(createRelease("v1.2.0", { api, web: "web:3" }));

    expect(deployment).toMatchObject({ application: "api", result: "returned" });
    expect(deployment?.reason).toContain('column "missing" does not exist');
    expect(next).toBeUndefined();
    expect([await readImage(API), await readImage(WEB)]).toEqual(["api:1", "web:2"]);
    expect(await readStart(API)).toBe(started);
    expect(await query("select * from player")).toBe("Ada");
  });

  // [test:production-infrastructure/fr-027-schema#1]
  it("brings back the API of the release before on the newer schema", async () => {
    const api = await buildStandIn(server, {
      image: "api:sick",
      sql: "alter table player add column if not exists level int",
      healthy: false,
    });
    const deployments = await start(createRelease("v1.3.0", { api, web: "web:2" }));

    expect(summarize(deployments)).toEqual(["api returned"]);
    expect(await readImage(API)).toBe("api:1");
    expect(await inspect(API, "{{.State.Health.Status}}")).toBe("healthy");
    expect(await query("select name, level is null from player")).toBe("Ada|t");
  });

  // [test:production-infrastructure/fr-027#1]
  it("brings back the tag before if the new one never becomes healthy", async () => {
    const [deployment] = await start(createRelease("v1.3.1", { api: "api:1", web: "web:sick" }), [
      "web",
    ]);
    expect(deployment).toMatchObject({ application: "web", result: "returned" });
    expect(deployment?.reason).toContain("is unhealthy");
    expect(await readImage(WEB)).toBe("web:2");
    expect(await inspect(WEB, "{{.State.Health.Status}}")).toBe("healthy");
    expect(await readTag("knit-arcade-web")).toBe("deploy/v1.1.0");
  });

  // [test:production-infrastructure/fr-027-registry#1]
  it("never stops the running release if the registry does not answer", async () => {
    const started = await readStart(WEB);
    const web = `127.0.0.1:9/web@sha256:${"0".repeat(64)}`;
    const release = createRelease("v1.4.0", { api: "api:1", web });
    expect(summarize(await start(release, ["web"]))).toEqual(["web returned"]);
    expect(await readStart(WEB)).toBe(started);
  });

  it("replaces a container that has an old credential", async () => {
    const release = createRelease("v1.1.0", { api: "api:1", web: "web:2" });
    expect(summarize(await start(release, ["web"]))).toEqual(["web deployed"]);
    // As after a rotation that was interrupted: Pier has the new value everywhere, and the container does not.
    const value = "0".repeat(32);
    for (const name of ["knit-arcade-errors", "knit-arcade-web"]) {
      /* oxlint-disable eslint/no-await-in-loop -- in the order of a rotation */
      const id = (await server.pier.findStack(name))?.id ?? "";
      const present = await server.pier.readEnvironment(id);
      await server.pier.writeEnvironment(id, { ...present, ERRORS_WEB_KEY: value });
      /* oxlint-enable eslint/no-await-in-loop */
    }
    expect(await inspect(WEB, "{{json .Config.Env}}")).not.toContain(value);
    expect(summarize(await start(release, ["web"]))).toEqual(["web deployed"]);
    expect(await inspect(WEB, "{{json .Config.Env}}")).toContain(value);
    // Only as a part of the address that the definition names.
    expect(await inspect(WEB, "{{json .Config.Env}}")).not.toContain("ERRORS_WEB_KEY");
  });

  // [test:production-infrastructure/fr-005-token#1]
  it("stops with a token that is not valid, and leaves the running release alone", async () => {
    const started = [await readStart(API), await readStart(WEB)];
    const pier = server.connect("wrong");
    const refused = deploy({ pier, release: first, applications: ["api"], mask: () => {} });
    await expect(refused).rejects.toThrow("Pier refused the token");
    expect([await readStart(API), await readStart(WEB)]).toEqual(started);
  });

  // [test:production-infrastructure/fr-029-interrupted#1]
  it("is completed by the same deployment after it stopped between two applications", async () => {
    const release = createRelease("v1.5.0", {
      api: await buildStandIn(server, { image: "api:2" }),
      web: await buildStandIn(server, { image: "web:3" }),
    });
    await start(release, ["api"]);
    expect([await readImage(API), await readImage(WEB)]).toEqual(["api:2", "web:2"]);

    const started = await readStart(API);
    expect(summarize(await start(release))).toEqual(["api deployed", "web deployed"]);
    expect([await readImage(API), await readImage(WEB)]).toEqual(["api:2", "web:3"]);
    expect(await readStart(API)).toBe(started);
  });

  // [test:production-infrastructure/fr-028#1]
  it("returns one application to an earlier release", async () => {
    expect(summarize(await start(first, ["web"]))).toEqual(["web deployed"]);
    expect([await readImage(API), await readImage(WEB)]).toEqual(["api:2", "web:1"]);
  });

  // [test:production-infrastructure/fr-041#1]
  it("can be started in the panel for each tag, with the same images", async () => {
    const id = await readId("knit-arcade-web");
    const { tags } = z
      .object({ tags: z.array(z.string()) })
      .parse(await server.request("GET", `/resources/${id}/git/tags`));
    expect(tags).toEqual(expect.arrayContaining(["deploy/v1.0.0", "deploy/v1.1.0"]));
    const started = await readStart(API);

    const body = JSON.stringify({ tag: "deploy/v1.1.0" });
    await server.request("POST", `/resources/${id}/deploy`, { body });
    await expect.poll(() => readTag("knit-arcade-web"), { timeout: 60_000 }).toBe("deploy/v1.1.0");
    expect(await readImage(WEB)).toBe("web:2");
    expect(await readStart(API)).toBe(started);
    const [latest] = z
      .array(z.object({ branch: z.string(), ref_type: z.string(), status: z.string() }))
      .parse(await server.request("GET", `/resources/${id}/deployments`));
    expect(latest).toMatchObject({ branch: "deploy/v1.1.0", ref_type: "tag" });
  });

  describe("without a store", () => {
    let serving: Release;

    // [test:platform-quality/fr-022#1]
    it("releases, returns and restarts the API while the ephemeral store is down", async () => {
      serving = createRelease("v1.6.0", {
        api: await buildStandIn(server, { image: "api:serving" }),
        web: "web:2",
      });
      expect(summarize(await start(serving, ["api"]))).toEqual(["api deployed"]);
      expect(await ask("/health/ready")).toBe("200");
      const api = await buildStandIn(server, { image: "api:next" });
      await runWithout(VALKEY, async () => {
        const next = createRelease("v1.7.0", { api, web: "web:2" });
        expect(summarize(await start(next, ["api"]))).toEqual(["api deployed"]);
        expect([await readImage(API), await readHealth()]).toEqual(["api:next", "healthy"]);

        expect(summarize(await start(serving, ["api"]))).toEqual(["api deployed"]);
        expect([await readImage(API), await readHealth()]).toEqual(["api:serving", "healthy"]);

        const before = await readStart(API);
        await server.run(["docker", "restart", API]);
        await waitForHealth();
        expect(await readStart(API)).not.toBe(before);

        // The readiness goes on naming what is missing.
        expect([await ask("/health/serving"), await ask("/health/ready")]).toEqual(["200", "503"]);
      });
      expect(await ask("/health/ready")).toBe("200");
    });

    // [test:platform-quality/fr-022-database#1]
    it("does not release the API while the database is down, and keeps the one before", async () => {
      const api = await buildStandIn(server, { image: "api:late" });
      await runWithout(POSTGRES, async () => {
        const late = createRelease("v1.8.0", { api, web: "web:2" });
        const [deployment] = await start(late, ["api"]);
        expect(deployment?.result).not.toBe("deployed");
        expect(deployment?.reason).toContain("v1.8.0");
        expect(await readImage(API)).toBe("api:serving");
        expect(await ask("/health/serving")).toBe("503");
      });
      expect(await ask("/health/serving")).toBe("200");
      expect(await readImage(API)).toBe("api:serving");
    });
  });
});

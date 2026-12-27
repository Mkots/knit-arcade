import { createHash, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

import {
  addTask,
  backUp,
  bootstrap,
  deploy,
  readDefinition,
  readStatus,
  restore,
  type Release,
} from "@knit-arcade/operations";
import {
  GenericContainer,
  Network,
  type StartedNetwork,
  type StartedTestContainer,
} from "testcontainers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { startServer, type Server } from "./pier/server.ts";
import { buildStandIn, publishTag } from "./stand-ins.ts";

const RUSTFS =
  "rustfs/rustfs:1.1.0@sha256:2b7ab5b97481d4670de29826b09999ec809ad94e1825cec39642023477742620";
const POSTGRES = "pier-knit-arcade-data-postgres-1";
const API = "pier-knit-arcade-api-api-1";
const STORAGE = "pier-knit-arcade-storage-rustfs-1";
const SCHEDULE = "pier-knit-arcade-jobs-schedule-1";
const COPY = { user: "copy", password: randomUUID(), bucket: "other-place" };
const infrastructure = new URL("../../../infrastructure/", import.meta.url);

const backupSchema = z.object({ backup: z.string() });
const checkSchema = z.object({
  tables: z.number(),
  rows: z.number(),
  checksum: z.string(),
  events: z.number(),
  assets: z.number(),
});

/** Provisions a server, with a stand-in for the API and the real jobs. */
async function provision(server: Server): Promise<void> {
  await bootstrap({ pier: server.pier, resolve, mask: () => {}, report: () => {} });
  await server.copy([
    {
      source: fileURLToPath(new URL("docker/jobs.Dockerfile", infrastructure)),
      target: "/jobs/Dockerfile",
    },
    {
      source: fileURLToPath(new URL("jobs/dist/main.mjs", infrastructure)),
      target: "/jobs/main.mjs",
    },
  ]);
  await server.run(["docker", "build", "--quiet", "--tag", "jobs:1", "/jobs"]);
  const api = await buildStandIn(server, {
    image: "api:1",
    sql: "create schema if not exists game; create table if not exists game.player (id int primary key, name text)",
  });
  const release: Release = {
    version: "v1.0.0",
    commit: "0".repeat(40),
    applications: {
      api: entry(api),
      jobs: entry("jobs:1"),
      web: entry("unused"),
      sandbox: entry("unused"),
      ui: entry("unused"),
    },
  };
  const applications = ["api", "jobs"] as const;
  const repository = await publishTag(server, release);
  const deployments = await deploy({
    pier: server.pier,
    release,
    applications,
    repository,
    mask: () => {},
  });
  expect(deployments.map(({ result }) => result)).toEqual(["deployed", "deployed"]);
}

/** Lists the files that have one of the values. */
function search(values: readonly string[], place: string): string {
  return `grep -rlaF ${values.map((value) => `-e ${value}`).join(" ")} ${place}`;
}

const resolve = async () => ["192.0.2.1"];
const entry = (image: string) => ({ commit: "0".repeat(40), image });

describe("Backups", () => {
  let network: StartedNetwork;
  let otherPlace: StartedTestContainer;
  let server: Server;
  let first = "";
  let events = 0;

  beforeAll(async () => {
    network = await new Network().start();
    otherPlace = await new GenericContainer(RUSTFS)
      .withNetwork(network)
      .withEnvironment({ RUSTFS_ACCESS_KEY: COPY.user, RUSTFS_SECRET_KEY: COPY.password })
      .start();
    server = await startServer(network);
    await provision(server);
    await query(
      "insert into game.player select n, 'Player ' || n from generate_series(1, 50000) n",
    );
    await store("rc object copy /etc/hostname storage/knit-arcade-assets/public/level.txt");
  });
  afterAll(async () => {
    await server[Symbol.asyncDispose]();
    await otherPlace.stop();
    await network.stop();
  });

  const query = (sql: string) =>
    server.run([
      "docker",
      "exec",
      POSTGRES,
      "psql",
      "-U",
      "postgres",
      "-d",
      "knit_arcade",
      "-qAtc",
      sql,
    ]);
  const readContent = () =>
    query("select sum(hashtextextended(p::text, 0)::numeric) from game.player p");
  const readStart = (container: string) =>
    server.run(["docker", "inspect", "-f", "{{.State.StartedAt}}", container]);
  const readEnvironment = async (name: string) => {
    const stack = await server.pier.findStack(name);
    return server.pier.readEnvironment(stack?.id ?? "");
  };
  const getCopyUrl = () => `http://${otherPlace.getIpAddress(network.getName())}:9000`;
  /** Runs a script with the client of the object storage, as its owner. */
  const store = async (script: string) => {
    const { STORAGE_ADMIN_USER, STORAGE_ADMIN_PASSWORD } =
      await readEnvironment("knit-arcade-storage");
    const login = `${STORAGE_ADMIN_USER}:${STORAGE_ADMIN_PASSWORD}`;
    const copy = getCopyUrl().replace("//", `//${COPY.user}:${COPY.password}@`);
    return server.run([
      "docker",
      "run",
      "--rm",
      "--network",
      "container:pier-knit-arcade-storage-rustfs-1",
      "--env",
      `RC_HOST_storage=http://${login}@127.0.0.1:9000`,
      "--env",
      `RC_HOST_copy=${copy}`,
      "jobs:1",
      "sh",
      "-ec",
      script,
    ]);
  };
  /** Reads the database of the error tracking while it runs. */
  const countEvents = async () => {
    const script = `const { DatabaseSync } = require("node:sqlite");
      console.log(new DatabaseSync("/errors/rustrak.db").prepare("select count(*) n from events").get().n)`;
    const options = ["--rm", "--volume", "knit-arcade-errors:/errors"];
    return Number(await server.run(["docker", "run", ...options, "jobs:1", "node", "-e", script]));
  };
  const readLines = async () => (await readStatus(server.pier)).lines.join("\n");
  const makeBackup = async () => backupSchema.parse(JSON.parse(await backUp(server.pier))).backup;
  /** Sends an error as an application does, with the key that it has. */
  const report = async () => {
    const { ERRORS_API_KEY } = await readEnvironment("knit-arcade-errors");
    return server.run([
      "curl",
      "-s",
      "-o",
      "/dev/null",
      "-w",
      "%{http_code}",
      "-H",
      `x-sentry-auth: Sentry sentry_version=7, sentry_key=${ERRORS_API_KEY}`,
      "-H",
      "content-type: application/json",
      "-d",
      JSON.stringify({ event_id: randomUUID().replaceAll("-", ""), message: "x" }),
      "http://127.0.0.1:18080/api/2/store/",
    ]);
  };

  // [test:production-infrastructure/fr-036#1]
  it("are made without a person, and appear in the status", async () => {
    const read = async () => (await readStatus(server.pier)).problems;
    // Only what was not released yet is missing.
    await expect
      .poll(read, { timeout: 60_000, interval: 1000 })
      .toEqual(
        ["game-server", "web", "sandbox", "memory-grid", "meteor-rush", "ui"].map(
          (name) => `knit-arcade-${name}: not deployed`,
        ),
      );

    const starts = await readStart(API);
    const { lines } = await readStatus(server.pier);
    const text = lines.join("\n");
    expect(text).toMatch(/^backup {2}latest: \d{4}-\d{2}-\d{2}T/m);
    expect(text).toContain("NOT copied to another place");
    expect(text).toMatch(/pier-knit-arcade-api-api-1: Up .*\(healthy\) {2}api:1/);
    expect(text).toMatch(/^disk {2}.* GB are free$/m);
    expect(text).toMatch(/^data {2}knit-arcade-objects: [\d.]+ GB$/m);
    expect(await readStart(API)).toBe(starts);
  });

  // [test:production-infrastructure/fr-036-failure#1]
  it("do not hide a service that has stopped", async () => {
    const valkey = "pier-knit-arcade-data-valkey-1";
    await server.run(["docker", "stop", valkey]);
    const { problems, lines } = await readStatus(server.pier);
    await server.run(["docker", "start", valkey]);
    expect(problems).toContain(`${valkey}: stopped`);
    expect(lines.join("\n")).toContain(`ok    ${POSTGRES}`);
  });

  // [test:production-infrastructure/fr-030#2]
  it("have the data of everything, and no credential", async () => {
    expect(await report()).toBe("200");
    await expect.poll(countEvents, { timeout: 30_000 }).toBe(1);
    first = await makeBackup();
    const stacks = ["data", "storage", "errors"].map((name) => `knit-arcade-${name}`);
    const environments = await Promise.all(stacks.map(readEnvironment));
    const credentials = environments.flatMap((entries) => Object.values(entries));
    expect(credentials.length).toBe(21);

    // Tokens are stored as a hash, and the keys of the projects as bytes. Both would be useless to find by their value.
    const hashes = credentials.map((value) => createHash("sha256").update(value).digest("hex"));
    const readKeys = `node -e 'const { DatabaseSync } = require("node:sqlite");
      const rows = new DatabaseSync("errors/rustrak.db").prepare("select hex(sentry_key) k from projects").all();
      console.log(rows.map((row) => row.k.toLowerCase()).join(","))'`;
    const output = await store(`
      rc object copy --recursive --format human --no-progress storage/knit-arcade-backups/backups/${first}/ /work/ >&2
      mkdir errors assets; tar -xzf errors.tar.gz -C errors; tar -xzf assets.tar.gz -C assets
      pg_restore -f platform.sql platform.dump
      if ${search([...credentials, ...hashes], "/work")}; then exit 9; fi
      ls assets/public/level.txt; grep -c 'Player ' platform.sql
      ${readKeys}`);
    const [asset, players, keys = ""] = output.split("\n").slice(-3);
    expect([asset, players]).toEqual(["assets/public/level.txt", "50000"]);
    expect(keys.split(",")).toHaveLength(3);
    expect(keys.split(",").filter((key) => credentials.includes(key))).toEqual([]);
    // The same search finds the token in the database that is in use.
    const live = "/var/lib/docker/volumes/knit-arcade-errors/_data";
    expect(await server.run(["sh", "-c", search(hashes, live)])).toContain("rustrak.db");
  });

  // [test:production-infrastructure/fr-031#1]
  it("are complete only with a manifest whose checksums are right", async () => {
    const root = `storage/knit-arcade-backups/backups/${first}`;
    const objects = ["platform.dump", "errors.tar.gz", "assets.tar.gz"];
    const output = await store(
      `${objects.map((name) => `rc object show ${root}/${name} | sha256sum | cut -c 1-64`).join("\n")}
       rc object show ${root}/manifest.json`,
    );
    const [, , , ...manifest] = output.split("\n");
    const sums = output.split("\n").slice(0, 3);
    const { objects: entries } = z
      .object({ objects: z.record(z.string(), z.object({ sha256: z.string() })) })
      .parse(JSON.parse(manifest.join("\n")));
    expect(objects.map((name) => entries[name]?.sha256)).toEqual(sums);
  });

  it("are removed from the storage when they are too old", async () => {
    // With the one of today, the first two are neither among 7 days, nor the newest one of their week or month.
    const names = Array.from({ length: 8 }, (_, index) => `2020-01-0${index + 1}T00-00-00Z`);
    const root = "storage/knit-arcade-backups/backups";
    const copies = names.map(
      (name) => `rc object copy /etc/hostname ${root}/${name}/manifest.json >&2`,
    );
    await store(copies.join("\n"));
    const list = () => store(`rc object list --recursive --json ${root}/`);
    const readOld = (text: string) => names.filter((name) => text.includes(name));
    expect(readOld(await list())).toEqual(names);
    const latest = await makeBackup();
    const left = await list();
    expect(readOld(left)).toEqual(names.slice(2));
    expect(left).toContain(`${latest}/manifest.json`);
    expect(left).toContain(`${first}/manifest.json`);
  });

  it("run without the credentials that only a restoration needs", async () => {
    const format = "{{json .Config.Env}}";
    const environment = await server.run(["docker", "inspect", "--format", format, SCHEDULE]);
    expect(environment).toContain("STORAGE_PASSWORD=");
    expect(environment).not.toMatch(/RESTORE|MIGRATIONS|ERRORS_\w+_KEY/);
    const [jobs, task] = await Promise.all(["jobs.yaml", "task.yaml"].map(readDefinition));
    const add = (...command: string[]) => addTask(jobs ?? "", task ?? "", command);
    for (const definition of [add("backup"), add("restore", first, "isolated")]) {
      expect(definition).toContain("STORAGE_BACKUP_PASSWORD");
      expect(definition).not.toMatch(/RESTORE_|MIGRATIONS|ADMIN/);
    }
    const restoration = add("restore", first, "production");
    expect(restoration).toContain("RESTORE_STORAGE_PASSWORD: ${STORAGE_RESTORE_PASSWORD:?}");
    expect(restoration).not.toContain("ADMIN");
  });

  // [test:production-infrastructure/sc-002#1]
  it("can be restored in isolation within 5 minutes, with equal content", async () => {
    const [content, start, begin] = [await readContent(), await readStart(API), Date.now()];
    const answer = await restore({ pier: server.pier, backup: first, target: "isolated" });
    expect(Date.now() - begin).toBeLessThan(5 * 60_000);
    expect(checkSchema.parse(JSON.parse(answer))).toMatchObject({
      tables: 1,
      rows: 50_000,
      checksum: content,
      assets: 1,
      events: 1,
    });
    expect(await readStart(API)).toBe(start);
  });

  // [test:production-infrastructure/fr-034-refused#1]
  it("are refused if one byte is different, before anything changes", async () => {
    const damaged = await makeBackup();
    const object = `storage/knit-arcade-backups/backups/${damaged}/platform.dump`;
    await store(`rc object copy --quiet ${object} /work/dump >&2
      printf X | dd of=dump bs=1 seek=2000 conv=notrunc 2>/dev/null
      rc object copy --quiet /work/dump ${object} >&2`);
    const [content, start] = [await readContent(), await readStart(API)];

    const refused = restore({ pier: server.pier, backup: damaged, target: "production" });
    await expect(refused).rejects.toThrow("platform.dump has another checksum");
    expect([await readContent(), await readStart(API)]).toEqual([content, start]);
    await restore({ pier: server.pier, backup: first, target: "isolated" });
  });

  // [test:production-infrastructure/fr-034#1]
  it("replace the data of production, after its present state was saved", async () => {
    const content = await readContent();
    await query(
      "delete from game.player where id > 10; set role knit_migrations; create table game.later (id int)",
    );
    const answer = await restore({ pier: server.pier, backup: first, target: "production" });

    expect(await readContent()).toBe(content);
    expect(await query("select to_regclass('game.later') is null")).toBe("t");
    const { saved } = z.object({ saved: z.string() }).parse(JSON.parse(answer));
    const present = await restore({ pier: server.pier, backup: saved, target: "isolated" });
    expect(checkSchema.parse(JSON.parse(present))).toMatchObject({ tables: 2, rows: 10 });
    // The API has its rights, also for what the next migration creates.
    await query("set role knit_migrations; create schema next; create table next.item (id int)");
    const count = "select (select count(*) from game.player), (select count(*) from next.item)";
    expect(await query(`set role knit_api; ${count}`)).toBe("50000|0");
    await query("drop schema next cascade");
    expect(await report()).toBe("200");
  });

  // [test:production-infrastructure/fr-033-storage#1]
  it("fail visibly without the object storage, while the platform serves", async () => {
    await server.run(["docker", "stop", STORAGE]);
    const read = async () => (await readStatus(server.pier)).problems.join("\n");
    expect(await read()).not.toContain(SCHEDULE);
    await expect(makeBackup()).rejects.toThrow("rc object");
    // One that was made by hand counts as well.
    await expect.poll(read, { timeout: 60_000 }).toMatch(new RegExp(`${SCHEDULE}: .*unhealthy`));
    await server.run(["docker", "restart", SCHEDULE]);
    await expect.poll(read, { timeout: 60_000 }).toContain("The latest backup failed");
    const ready = ["curl", "-s", "-o", "/dev/null", "-w", "%{http_code}"];
    expect(await server.run([...ready, "http://127.0.0.1:18082/health/ready"])).toBe("200");

    await server.run(["docker", "start", STORAGE]);
    await server.run(["docker", "restart", SCHEDULE]);
    await expect.poll(read, { timeout: 60_000 }).not.toContain("backup failed");
  });

  const configureCopy = async () => {
    const stack = await server.pier.findStack("knit-arcade-jobs");
    if (stack === undefined) throw new Error("The jobs are not deployed");
    await server.pier.writeEnvironment(stack.id, {
      ...(await server.pier.readEnvironment(stack.id)),
      BACKUP_COPY_URL: getCopyUrl(),
      BACKUP_COPY_BUCKET: COPY.bucket,
      BACKUP_COPY_USER: COPY.user,
      BACKUP_COPY_PASSWORD: COPY.password,
    });
  };

  // [test:production-infrastructure/fr-035#1]
  it("are copied to another place if one is configured", async () => {
    await store(`rc bucket create copy/${COPY.bucket} >&2`);
    await configureCopy();
    events = await countEvents();
    expect(events).toBeGreaterThan(0);
    first = await makeBackup();
    const list = await store(`rc object list --recursive --json copy/${COPY.bucket}/`);
    expect(list).toContain(`backups/${first}/manifest.json`);
    await expect.poll(readLines, { timeout: 60_000 }).toContain("backup  copied to another place");
  });

  // [test:production-infrastructure/fr-035-recovery#1]
  it("bring everything back on a new server after the first one was lost", async () => {
    const content = await readContent();
    await server[Symbol.asyncDispose]();
    server = await startServer(network);
    await provision(server);
    expect(await query("select count(*) from game.player")).toBe("0");

    await configureCopy();
    await restore({ pier: server.pier, backup: first, target: "production" });
    expect(await readContent()).toBe(content);
    expect(await store("rc object list --recursive storage/knit-arcade-assets/")).toContain(
      "level.txt",
    );
    expect(await countEvents()).toBe(events);
    expect(await report()).toBe("200");
  });
});

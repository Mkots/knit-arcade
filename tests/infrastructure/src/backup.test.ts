import { createHash } from "node:crypto";

import {
  addTask,
  describeVisits,
  readDefinition,
  readStatus,
  readVisits,
  restore,
} from "@knit-arcade/operations";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  checkSchema,
  createPlatform,
  findBackupImages,
  provisionWithJobs,
  SCHEDULE,
  STORAGE,
} from "./backups.ts";
import { startServer, type Server } from "./pier/server.ts";
import { API, POSTGRES } from "./platform.ts";

/** Lists the files that have one of the values. */
function search(values: readonly string[], place: string): string {
  return `grep -rlaF ${values.map((value) => `-e ${value}`).join(" ")} ${place}`;
}

describe("Backups", () => {
  let server: Server;
  let platform: ReturnType<typeof createPlatform>;
  let first = "";

  beforeAll(async () => {
    server = await startServer({ images: await findBackupImages() });
    platform = createPlatform(server);
    await provisionWithJobs(server);
    await platform.fill();
  });
  afterAll(() => server[Symbol.asyncDispose]());

  // [test:production-infrastructure/fr-036#1]
  it("are made without a person, and appear in the status", async () => {
    const read = async () => (await readStatus(server.pier)).problems;
    // Only what was not released yet is missing.
    await expect
      .poll(read, { timeout: 60_000, interval: 1000 })
      .toEqual(
        [
          "game-server",
          "cms-migrations",
          "cms",
          "web",
          "sandbox",
          "memory-grid",
          "meteor-rush",
          "dungeon-run",
          "ui",
        ].map((name) => `knit-arcade-${name}: not deployed`),
      );

    const starts = await platform.readStart(API);
    const { lines } = await readStatus(server.pier);
    const text = lines.join("\n");
    expect(text).toMatch(/^backup {2}latest: \d{4}-\d{2}-\d{2}T/m);
    expect(text).toContain("NOT copied to another place");
    expect(text).toMatch(/pier-knit-arcade-api-api-1: Up .*\(healthy\) {2}api:1/);
    expect(text).toMatch(/^disk {2}.* GB are free$/m);
    expect(text).toMatch(/^data {2}knit-arcade-objects: [\d.]+ GB$/m);
    expect(await platform.readStart(API)).toBe(starts);
  });

  it("share their image with the report about real visits, which only reads", async () => {
    await platform.query(
      `create schema platform;
       create table platform.web_vital_count (
         day date, page_type text, device text, metric text, bucket smallint, count bigint
       );
       insert into platform.web_vital_count
         values ((now() at time zone 'utc')::date - 1, 'lobby', 'phone', 'lcp', 4, 200)`,
    );
    const lines = describeVisits(await readVisits(server.pier));
    expect(lines[2]).toMatch(/^lobby +phone +LCP +200 +2000 to 2500 ms +2500 ms +met$/);
    // The backups that follow only have the data of these tests.
    await platform.query("drop schema platform cascade");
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
    expect(await platform.countEvents()).toBe(1);
    first = await platform.makeBackup();
    const stacks = ["data", "storage", "errors"].map((name) => `knit-arcade-${name}`);
    const environments = await Promise.all(stacks.map(platform.readEnvironment));
    const credentials = environments.flatMap((entries) => Object.values(entries));
    expect(credentials.length).toBe(27);

    // Tokens are stored as a hash, and the keys of the projects as bytes. Both would be useless to find by their value.
    const hashes = credentials.map((value) => createHash("sha256").update(value).digest("hex"));
    const readKeys = `node -e 'const { DatabaseSync } = require("node:sqlite");
      const rows = new DatabaseSync("errors/rustrak.db").prepare("select hex(sentry_key) k from projects").all();
      console.log(rows.map((row) => row.k.toLowerCase()).join(","))'`;
    const output = await platform.store(`
      rc object copy --recursive --format human --no-progress storage/knit-arcade-backups/backups/${first}/ /work/ >&2
      mkdir errors assets; tar -xzf errors.tar.gz -C errors; tar -xzf assets.tar.gz -C assets
      pg_restore -f platform.sql platform.dump
      if ${search([...credentials, ...hashes], "/work")}; then exit 9; fi
      ls assets/public/level.txt; grep -c 'Player ' platform.sql
      ${readKeys}`);
    const [asset, players, keys = ""] = output.split("\n").slice(-3);
    expect([asset, players]).toEqual(["assets/public/level.txt", "50000"]);
    expect(keys.split(",")).toHaveLength(5);
    expect(keys.split(",").filter((key) => credentials.includes(key))).toEqual([]);
    // The same search finds the token in the database that is in use.
    const live = "/var/lib/docker/volumes/knit-arcade-errors/_data";
    expect(await server.run(["sh", "-c", search(hashes, live)])).toContain("rustrak.db");
  });

  // [test:production-infrastructure/fr-031#1]
  it("are complete only with a manifest whose checksums are right", async () => {
    const root = `storage/knit-arcade-backups/backups/${first}`;
    const objects = ["platform.dump", "errors.tar.gz", "assets.tar.gz"];
    const output = await platform.store(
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
    await platform.store(copies.join("\n"));
    const list = () => platform.store(`rc object list --recursive --json ${root}/`);
    const readOld = (text: string) => names.filter((name) => text.includes(name));
    expect(readOld(await list())).toEqual(names);
    const latest = await platform.makeBackup();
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
    const [content, start, begin] = [
      await platform.readContent(),
      await platform.readStart(API),
      Date.now(),
    ];
    const answer = await restore({ pier: server.pier, backup: first, target: "isolated" });
    expect(Date.now() - begin).toBeLessThan(5 * 60_000);
    expect(checkSchema.parse(JSON.parse(answer))).toMatchObject({
      tables: 1,
      rows: 50_000,
      checksum: content,
      assets: 1,
      events: 1,
    });
    expect(await platform.readStart(API)).toBe(start);
  });

  // [test:production-infrastructure/fr-033-storage#1]
  it("fail visibly without the object storage, while the platform serves", async () => {
    await server.run(["docker", "stop", STORAGE]);
    const read = async () => (await readStatus(server.pier)).problems.join("\n");
    expect(await read()).not.toContain(SCHEDULE);
    await expect(platform.makeBackup()).rejects.toThrow("rc object");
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
});

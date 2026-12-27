import { readStatus, restore } from "@knit-arcade/operations";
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
import { API } from "./platform.ts";

describe("Backups that are needed", () => {
  let server: Server;
  let platform: ReturnType<typeof createPlatform>;
  let first = "";

  beforeAll(async () => {
    server = await startServer({ images: await findBackupImages() });
    platform = createPlatform(server);
    await provisionWithJobs(server);
    await platform.fill();
    first = await platform.makeBackup();
  });
  afterAll(() => server[Symbol.asyncDispose]());

  // [test:production-infrastructure/fr-034-refused#1]
  it("are refused if one byte is different, before anything changes", async () => {
    const damaged = await platform.makeBackup();
    const object = `storage/knit-arcade-backups/backups/${damaged}/platform.dump`;
    await platform.store(`rc object copy --quiet ${object} /work/dump >&2
      printf X | dd of=dump bs=1 seek=2000 conv=notrunc 2>/dev/null
      rc object copy --quiet /work/dump ${object} >&2`);
    const [content, start] = [await platform.readContent(), await platform.readStart(API)];

    const refused = restore({ pier: server.pier, backup: damaged, target: "production" });
    await expect(refused).rejects.toThrow("platform.dump has another checksum");
    expect([await platform.readContent(), await platform.readStart(API)]).toEqual([content, start]);
    await restore({ pier: server.pier, backup: first, target: "isolated" });
  });

  // [test:production-infrastructure/fr-034#1]
  it("replace the data of production, after its present state was saved", async () => {
    const content = await platform.readContent();
    await platform.query(
      "delete from game.player where id > 10; set role knit_migrations; create table game.later (id int)",
    );
    const answer = await restore({ pier: server.pier, backup: first, target: "production" });

    expect(await platform.readContent()).toBe(content);
    expect(await platform.query("select to_regclass('game.later') is null")).toBe("t");
    const { saved } = z.object({ saved: z.string() }).parse(JSON.parse(answer));
    const present = await restore({ pier: server.pier, backup: saved, target: "isolated" });
    expect(checkSchema.parse(JSON.parse(present))).toMatchObject({ tables: 2, rows: 10 });
    // The API has its rights, also for what the next migration creates.
    await platform.query(
      "set role knit_migrations; create schema next; create table next.item (id int)",
    );
    const count = "select (select count(*) from game.player), (select count(*) from next.item)";
    expect(await platform.query(`set role knit_api; ${count}`)).toBe("50000|0");
    await platform.query("drop schema next cascade");
    expect(await platform.report()).toBe("200");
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

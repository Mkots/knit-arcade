import { randomUUID } from "node:crypto";

import { restore } from "@knit-arcade/operations";
import {
  GenericContainer,
  Network,
  type StartedNetwork,
  type StartedTestContainer,
} from "testcontainers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type Copy, createPlatform, findBackupImages, provisionWithJobs } from "./backups.ts";
import { startServer, type Server } from "./pier/server.ts";

const RUSTFS =
  "rustfs/rustfs:1.1.0@sha256:2b7ab5b97481d4670de29826b09999ec809ad94e1825cec39642023477742620";

describe("Backups at another place", () => {
  let network: StartedNetwork;
  let otherPlace: StartedTestContainer;
  let copy: Copy;
  let lost: Server;
  let next: Server;
  let backup = "";
  let events = 0;
  let content = "";

  // Both servers know nothing of each other, so they are provided at the same time.
  beforeAll(async () => {
    const account = { user: "copy", password: randomUUID(), bucket: "other-place" };
    network = await new Network().start();
    const images = await findBackupImages();
    [otherPlace, lost, next] = await Promise.all([
      new GenericContainer(RUSTFS)
        .withNetwork(network)
        .withEnvironment({ RUSTFS_ACCESS_KEY: account.user, RUSTFS_SECRET_KEY: account.password })
        .start(),
      startServer({ network, images }),
      startServer({ network, images }),
    ]);
    copy = { ...account, url: `http://${otherPlace.getIpAddress(network.getName())}:9000` };
    await Promise.all([provisionWithJobs(lost), provisionWithJobs(next)]);
    const platform = createPlatform(lost, copy);
    await platform.fill();
  });
  afterAll(async () => {
    await next[Symbol.asyncDispose]();
    await otherPlace.stop();
    await network.stop();
  });

  // [test:production-infrastructure/fr-035#1]
  it("are made if one is configured", async () => {
    const platform = createPlatform(lost, copy);
    await platform.store(`rc bucket create copy/${copy.bucket} >&2`);
    await platform.configureCopy();
    events = await platform.countEvents();
    expect(events).toBeGreaterThan(0);
    backup = await platform.makeBackup();
    const list = await platform.store(`rc object list --recursive --json copy/${copy.bucket}/`);
    expect(list).toContain(`backups/${backup}/manifest.json`);
    await expect
      .poll(platform.readLines, { timeout: 60_000 })
      .toContain("backup  copied to another place");
    content = await platform.readContent();
  });

  // [test:production-infrastructure/fr-035-recovery#1]
  it("bring everything back on a new server after the first one was lost", async () => {
    await lost[Symbol.asyncDispose]();
    const platform = createPlatform(next, copy);
    expect(await platform.query("select count(*) from game.player")).toBe("0");

    await platform.configureCopy();
    await restore({ pier: next.pier, backup, target: "production" });
    expect(await platform.readContent()).toBe(content);
    expect(
      await platform.store("rc object list --recursive storage/knit-arcade-assets/"),
    ).toContain("level.txt");
    expect(await platform.countEvents()).toBe(events);
    expect(await platform.report()).toBe("200");
  });
});

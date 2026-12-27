import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { backUp, readStatus } from "@knit-arcade/operations";
import { vi } from "vitest";
import { z } from "zod";

import type { Server } from "./pier/server.ts";
import { createOperator, createRelease, findAllImages, POSTGRES, provision } from "./platform.ts";
import { buildStandIn } from "./stand-ins.ts";

export const STORAGE = "pier-knit-arcade-storage-rustfs-1";
export const SCHEDULE = "pier-knit-arcade-jobs-schedule-1";

const infrastructure = new URL("../../../infrastructure/", import.meta.url);
const backupSchema = z.object({ backup: z.string() });
/** What the restoration into an isolated database reports. */
export const checkSchema = z.object({
  tables: z.number(),
  rows: z.number(),
  checksum: z.string(),
  events: z.number(),
  assets: z.number(),
});

/** A storage at another place. */
export interface Copy {
  readonly url: string;
  readonly user: string;
  readonly password: string;
  readonly bucket: string;
}

/** The images of all services, and those that the image of the jobs starts from. */
export async function findBackupImages(): Promise<string[]> {
  const dockerfile = await readFile(new URL("docker/jobs.Dockerfile", infrastructure), "utf8");
  const bases = [...dockerfile.matchAll(/^FROM (\S+)/gm)].map(([, image = ""]) => image);
  return [...(await findAllImages()), ...bases];
}

/** Provides all services, a stand-in for the API and the real jobs. */
export async function provisionWithJobs(server: Server): Promise<void> {
  const [api, jobs] = await Promise.all([
    buildStandIn(server, {
      image: "api:1",
      sql: "create schema if not exists game; create table if not exists game.player (id int primary key, name text)",
    }),
    buildJobs(server),
    provision(server),
  ]);
  await createOperator(server).prepare(createRelease("v1.0.0", { api, jobs }), ["api", "jobs"]);
}

async function buildJobs(server: Server): Promise<string> {
  const files = { "docker/jobs.Dockerfile": "Dockerfile", "jobs/dist/main.mjs": "main.mjs" };
  await server.copy(
    Object.entries(files).map(([source, target]) => ({
      source: fileURLToPath(new URL(source, infrastructure)),
      target: `/jobs/${target}`,
    })),
  );
  await server.run(["docker", "build", "--quiet", "--tag", "jobs:1", "/jobs"]);
  return "jobs:1";
}

/** Uses the platform on a server as its users and its owner do. */
export function createPlatform(server: Server, copy?: Copy) {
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
  /** Runs a script with the client of the object storage, as its owner. */
  const store = async (script: string) => {
    const { STORAGE_ADMIN_USER, STORAGE_ADMIN_PASSWORD } =
      await readEnvironment("knit-arcade-storage");
    const login = `${STORAGE_ADMIN_USER}:${STORAGE_ADMIN_PASSWORD}`;
    const other = copy?.url.replace("//", `//${copy.user}:${copy.password}@`);
    return server.run([
      "docker",
      "run",
      "--rm",
      "--network",
      `container:${STORAGE}`,
      "--env",
      `RC_HOST_storage=http://${login}@127.0.0.1:9000`,
      ...(other === undefined ? [] : ["--env", `RC_HOST_copy=${other}`]),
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
  const configureCopy = async () => {
    if (copy === undefined) throw new Error("There is no other place");
    const stack = await server.pier.findStack("knit-arcade-jobs");
    if (stack === undefined) throw new Error("The jobs are not deployed");
    await server.pier.writeEnvironment(stack.id, {
      ...(await server.pier.readEnvironment(stack.id)),
      BACKUP_COPY_URL: copy.url,
      BACKUP_COPY_BUCKET: copy.bucket,
      BACKUP_COPY_USER: copy.user,
      BACKUP_COPY_PASSWORD: copy.password,
    });
  };

  /** Puts data into the database, the storage and the error tracking. */
  const fill = async () => {
    await query(
      "insert into game.player select n, 'Player ' || n from generate_series(1, 50000) n",
    );
    await store("rc object copy /etc/hostname storage/knit-arcade-assets/public/level.txt");
    const status = await report();
    if (status !== "200") throw new Error(`The error tracking answered ${status}`);
    await vi.waitUntil(async () => (await countEvents()) === 1, { timeout: 30_000, interval: 500 });
  };
  return {
    query,
    readContent,
    readStart,
    readEnvironment,
    store,
    countEvents,
    readLines,
    makeBackup,
    report,
    configureCopy,
    fill,
  };
}

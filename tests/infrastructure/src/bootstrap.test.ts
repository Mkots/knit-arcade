import { bootstrap } from "@knit-arcade/operations";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startServer, type Server } from "./pier/server.ts";

const DATA = "pier-knit-arcade-data";
const STACKS = ["knit-arcade-data", "knit-arcade-storage", "knit-arcade-errors"];
const CLIENT =
  "rustfs/rc:v0.1.40@sha256:2efea3a709947d58b6d501aa62272dad09970de8225664875e7b3f733d558f43";

describe("Provisioning", () => {
  let server: Server;
  const masked = new Set<string>();
  const provision = async () => {
    const lines: string[] = [];
    await bootstrap({
      pier: server.pier,
      mask: (value) => masked.add(value),
      report: (line) => lines.push(line),
    });
    return lines;
  };

  beforeAll(async () => {
    server = await startServer();
    await provision();
  });
  afterAll(() => server[Symbol.asyncDispose]());

  const readEnvironment = async (name: string) => {
    const stack = await server.pier.findStack(name);
    return server.pier.readEnvironment(stack?.id ?? "");
  };
  const readAll = () => Promise.all(STACKS.map((name) => readEnvironment(name)));
  const readStarts = () =>
    server.run(["sh", "-c", "docker inspect -f '{{.Name}} {{.State.StartedAt}}' $(docker ps -aq)"]);
  /** Runs SQL as a role of the database, from the private network. */
  const query = async (role: string, credential: string, sql: string) => {
    const { [credential]: password = "" } = await readEnvironment("knit-arcade-data");
    const url = `postgres://${role}:${password}@10.87.10.2/knit_arcade`;
    return server.run(["docker", "exec", `${DATA}-postgres-1`, "psql", url, "-Atc", sql]);
  };

  // [test:production-infrastructure/fr-003#1]
  it("keeps data and running services when it is repeated", async () => {
    await query("knit_migrations", "POSTGRES_MIGRATIONS_PASSWORD", "create table kept (id int)");
    const starts = await readStarts();

    expect(await provision()).toEqual([
      "knit-arcade-data: unchanged",
      "knit-arcade-storage: unchanged",
      "knit-arcade-errors: unchanged",
      "knit-arcade-static: unchanged",
    ]);
    expect(await readStarts()).toBe(starts);
    const sql = "select count(*) from kept";
    expect(await query("knit_migrations", "POSTGRES_MIGRATIONS_PASSWORD", sql)).toBe("0");
  });

  // [test:production-infrastructure/fr-004#2]
  it("creates each credential once, and hides all of them", async () => {
    const before = await readAll();
    const values = before.flatMap((environment) => Object.values(environment));

    expect(values).toHaveLength(15);
    expect(new Set(values).size).toBe(15);
    for (const value of values) expect(value).toMatch(/^[\da-f]{20,}$/);
    expect([...masked].toSorted()).toEqual(values.toSorted());
    await provision();
    expect(await readAll()).toEqual(before);
    const modes = await server.run(["sh", "-c", "stat -c '%a %U' /opt/pier/data/stacks/*/.env"]);
    expect(new Set(modes.split("\n"))).toEqual(new Set(["600 root"]));
  });

  // [test:production-infrastructure/fr-011#1]
  it("gives the application a role that cannot change the schema", async () => {
    const migrate = "create schema game; create table game.score (id int)";
    await query("knit_migrations", "POSTGRES_MIGRATIONS_PASSWORD", migrate);

    const asApi = (sql: string) => query("knit_api", "POSTGRES_API_PASSWORD", sql);
    expect(await asApi("insert into game.score values (1) returning id")).toContain("1");
    await expect(asApi("create table game.other (id int)")).rejects.toThrow("permission denied");
    await expect(asApi("drop table game.score")).rejects.toThrow("must be owner");
    await expect(asApi("create schema other")).rejects.toThrow("permission denied");
    const superusers = "select string_agg(rolname, ',') from pg_roles where rolsuper";
    expect(await asApi(superusers)).toBe("postgres");
  });

  // [test:production-infrastructure/fr-006#2]
  it("lets nobody outside of the private network reach the stores", async () => {
    const connect = (network: string, host: string, port: number) =>
      server.run(
        `docker run --quiet --rm --network ${network} alpine:3.22 nc -z -w 2 ${host} ${port}`.split(
          " ",
        ),
      );
    await expect(connect("knit-arcade-data", "10.87.10.2", 5432)).resolves.toBe("");
    await expect(connect("knit-arcade-data", "10.87.10.3", 6379)).resolves.toBe("");

    for (const [service, port] of [
      ["postgres", 5432],
      ["valkey", 6379],
    ] as const) {
      const format = '{{(index .NetworkSettings.Networks "pier-net").IPAddress}}';
      const name = `${DATA}-${service}-1`;
      const address = await server.run(["docker", "inspect", "-f", format, name]);
      expect(address).toMatch(/^\d+\./);
      await expect(connect("pier-net", address, port)).rejects.toThrow("failed");
      await expect(connect("bridge", "172.17.0.1", port)).rejects.toThrow("failed");
    }
    const listening = await server.run(["sh", "-c", "docker ps --format '{{.Names}} {{.Ports}}'"]);
    const open = listening.split("\n").filter((line) => line.includes("0.0.0.0:"));
    expect(open.map((line) => line.split(" ", 1)[0])).toEqual(["pier-traefik"]);
  });

  /** Uses the object storage as one of its users. */
  const store = async (user: "ADMIN" | "BACKUP", ...command: string[]) => {
    const environment = await readEnvironment("knit-arcade-storage");
    const login = [environment[`STORAGE_${user}_USER`], environment[`STORAGE_${user}_PASSWORD`]];
    const host = `RC_HOST_storage=http://${login.join(":")}@rustfs:9000`;
    const network = ["--network", "knit-arcade-storage"];
    const script = ["sh", "-c", `echo content > /tmp/file && rc ${command.join(" ")}`];
    const options = ["--rm", ...network, "--env", host, "--entrypoint", script[0] ?? ""];
    return server.run(["docker", "run", ...options, CLIENT, ...script.slice(1)]);
  };
  const readStatus = (path: string) =>
    server.run(["curl", "-s", "-o", "/dev/null", "-w", "%{http_code}", `localhost:19000/${path}`]);

  // [test:production-infrastructure/fr-014#1]
  it("lets visitors read public assets and nothing else", async () => {
    await store("ADMIN", "object", "copy", "/tmp/file", "storage/knit-arcade-assets/public/a.txt");
    await store("ADMIN", "object", "copy", "/tmp/file", "storage/knit-arcade-assets/private/a.txt");
    await store("ADMIN", "object", "copy", "/tmp/file", "storage/knit-arcade-backups/a.txt");
    await store("ADMIN", "object", "copy", "/tmp/file", "storage/knit-arcade-releases/a.txt");

    expect(await readStatus("knit-arcade-assets/public/a.txt")).toBe("200");
    for (const path of ["knit-arcade-assets/private/a.txt", "knit-arcade-assets/"]) {
      expect(await readStatus(path)).toBe("403");
    }
    for (const bucket of ["knit-arcade-backups", "knit-arcade-releases"]) {
      expect(await readStatus(`${bucket}/a.txt`)).toBe("403");
      expect(await readStatus(`${bucket}/`)).toBe("403");
    }
  });

  // [test:production-infrastructure/fr-015#1]
  it("limits the backups to their bucket, and to reading the assets", async () => {
    const copy = (target: string) => store("BACKUP", "object", "copy", "/tmp/file", target);
    await copy("storage/knit-arcade-backups/b.txt");
    await store("BACKUP", "object", "stat", "storage/knit-arcade-assets/private/a.txt");

    await expect(copy("storage/knit-arcade-assets/b.txt")).rejects.toThrow("failed");
    await expect(copy("storage/knit-arcade-releases/b.txt")).rejects.toThrow("failed");
    await expect(store("BACKUP", "admin", "user", "ls", "storage")).rejects.toThrow("failed");
  });
});

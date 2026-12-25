import { bootstrap } from "@knit-arcade/operations";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startServer, type Server } from "./pier/server.ts";

const DATA = "pier-knit-arcade-data";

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

    expect(await provision()).toEqual(["knit-arcade-data: unchanged"]);
    expect(await readStarts()).toBe(starts);
    const sql = "select count(*) from kept";
    expect(await query("knit_migrations", "POSTGRES_MIGRATIONS_PASSWORD", sql)).toBe("0");
  });

  // [test:production-infrastructure/fr-004#2]
  it("creates each credential once, and hides all of them", async () => {
    const before = await readEnvironment("knit-arcade-data");
    const values = Object.values(before);

    expect(values).toHaveLength(5);
    expect(new Set(values).size).toBe(5);
    for (const value of values) expect(value).toMatch(/^[\da-f]{64}$/);
    expect([...masked].toSorted()).toEqual(values.toSorted());
    await provision();
    expect(await readEnvironment("knit-arcade-data")).toEqual(before);
    const modes = await server.run(["sh", "-c", "stat -c '%a %U' /opt/pier/data/stacks/*/.env"]);
    expect(modes).toBe("600 root");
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
});

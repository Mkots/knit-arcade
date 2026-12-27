import { bootstrap, createStack, type Pier, rotate } from "@knit-arcade/operations";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startServer, type Server } from "./pier/server.ts";
import { findAllImages } from "./platform.ts";

const DATA = "pier-knit-arcade-data";
const STACKS = ["knit-arcade-data", "knit-arcade-storage", "knit-arcade-errors"];
const MIGRATIONS = ["knit_migrations", "POSTGRES_MIGRATIONS_PASSWORD"] as const;
const CADDY =
  "caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0";
const CLIENT =
  "rustfs/rc:v0.1.40@sha256:2efea3a709947d58b6d501aa62272dad09970de8225664875e7b3f733d558f43";

describe("Provisioning", () => {
  let server: Server;
  const masked = new Set<string>();
  const provision = async (pier: Pier = server.pier) => {
    const lines: string[] = [];
    await bootstrap({
      pier,
      resolve: async () => ["192.0.2.1"],
      mask: (value) => masked.add(value),
      report: (line) => lines.push(line),
    });
    return lines;
  };

  beforeAll(async () => {
    server = await startServer({ images: await findAllImages() });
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
    await query(...MIGRATIONS, "create table kept (id int)");
    const starts = await readStarts();

    expect(await provision()).toEqual([
      "knit-arcade-data: unchanged",
      "knit-arcade-storage: unchanged",
      "knit-arcade-errors: unchanged",
      "knit-arcade-static: unchanged",
    ]);
    expect(await readStarts()).toBe(starts);
    const sql = "select count(*) from kept";
    expect(await query(...MIGRATIONS, sql)).toBe("0");
  });

  // [test:production-infrastructure/fr-004#2]
  it("creates each credential once, and hides all of them", async () => {
    const before = await readAll();
    const values = before.flatMap((environment) => Object.values(environment));

    expect(values).toHaveLength(27);
    expect(new Set(values).size).toBe(27);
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
    await query(...MIGRATIONS, migrate);

    const asApi = (sql: string) => query("knit_api", "POSTGRES_API_PASSWORD", sql);
    expect(await asApi("insert into game.score values (1) returning id")).toContain("1");
    await expect(asApi("create table game.other (id int)")).rejects.toThrow("permission denied");
    await expect(asApi("drop table game.score")).rejects.toThrow("must be owner");
    await expect(asApi("create schema other")).rejects.toThrow("permission denied");
    const superusers = "select string_agg(rolname, ',') from pg_roles where rolsuper";
    expect(await asApi(superusers)).toBe("postgres");
  });

  it("gives the content management a role that reaches nothing but its own schema", async () => {
    await query(...MIGRATIONS, "create schema chess; create table chess.move (id int)");

    const asCms = (sql: string) => query("knit_cms", "POSTGRES_CMS_PASSWORD", sql);
    await asCms("create table cms.draft (id int); insert into cms.draft values (1)");
    await expect(asCms("select * from chess.move")).rejects.toThrow("permission denied");
    await expect(asCms("create schema other")).rejects.toThrow("permission denied");
    const asApi = query("knit_api", "POSTGRES_API_PASSWORD", "select * from cms.draft");
    await expect(asApi).rejects.toThrow("permission denied");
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
  const store = async (user: "ADMIN" | "BACKUP" | "RESTORE" | "CMS", ...command: string[]) => {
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

    // A restoration writes the assets, and can neither replace nor read a backup.
    const restored = (target: string) => store("RESTORE", "object", "copy", "/tmp/file", target);
    await restored("storage/knit-arcade-assets/private/r.txt");
    await expect(restored("storage/knit-arcade-backups/b.txt")).rejects.toThrow("failed");
    const read = store("RESTORE", "object", "show", "storage/knit-arcade-backups/b.txt");
    await expect(read).rejects.toThrow("failed");
  });

  it("limits the content management to its own pictures", async () => {
    const assets = "storage/knit-arcade-assets";
    const copy = (target: string) => store("CMS", "object", "copy", "/tmp/file", target);
    await copy(`${assets}/public/cms/c.txt`);
    expect(await readStatus("knit-arcade-assets/public/cms/c.txt")).toBe("200");
    await store("CMS", "object", "remove", `${assets}/public/cms/c.txt`);

    for (const target of [`${assets}/public/c.txt`, `${assets}/private/c.txt`]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
      await expect(copy(target)).rejects.toThrow("failed");
    }
    await expect(copy("storage/knit-arcade-backups/c.txt")).rejects.toThrow("failed");
    await expect(store("CMS", "object", "list", assets)).rejects.toThrow("failed");
  });

  /** Asks the proxy as a visitor does, without a valid certificate. */
  const visit = (name: string, path = "/") =>
    server.run(
      `curl -sk --max-time 5 -o /dev/null -w %{http_code}|%{redirect_url} --resolve ${name}:443:127.0.0.1 https://${name}${path}`.split(
        " ",
      ),
    );

  // The certificates are only real in production, where `infra:smoke` checks them.
  // [test:production-infrastructure/fr-010#1]
  it("leads every public name to its service, and always to HTTPS", async () => {
    await expect.poll(() => visit("s3.knit-arcade.win"), { timeout: 30_000 }).toMatch(/^403/);
    await expect
      .poll(() => visit("errors.knit-arcade.win", "/health"), { timeout: 30_000 })
      .toMatch(/^200/);
    await expect
      .poll(() => visit("www.knit-arcade.win", "/a?b=c"), { timeout: 30_000 })
      .toBe("301|https://knit-arcade.win/a?b=c");

    const names = (await server.pier.listDomains()).map(({ domain }) => domain);
    expect(names.toSorted()).toEqual(
      ["dungeon", "errors", "memory", "meteor", "s3", "sandbox", "ui", "www"].map(
        (name) => `${name}.knit-arcade.win`,
      ),
    );
    for (const name of names) {
      const options = ["-s", "-o", "/dev/null", "-w", "%{redirect_url}"];
      const target = ["--resolve", `${name}:80:127.0.0.1`, `http://${name}/a?b=c`];
      // oxlint-disable-next-line eslint/no-await-in-loop -- one name after the other
      expect(await server.run(["curl", ...options, ...target])).toBe(`https://${name}/a?b=c`);
    }
  });

  it("cannot order certificates for the public names from here", async () => {
    const order = ["docker", "exec", "pier-traefik", "wget", "-q", "-T", "5", "-O", "/dev/null"];
    await expect(
      server.run([...order, "https://acme-v02.api.letsencrypt.org/directory"]),
    ).rejects.toThrow("failed");
  });

  // [test:production-infrastructure/fr-007#1]
  it("leaves everything alone that belongs to somebody else", async () => {
    const definition = `services:\n  web:\n    image: ${CADDY}\n    ports:\n      - "127.0.0.1:19999:80"\n    volumes:\n      - files:/data\nvolumes:\n  files:\n    name: other-files\n`;
    const other = await createStack(server.pier, "other", definition);
    const { pier } = server;
    const domains = await pier.listDomains();
    const name = "ui.knit-arcade.win";
    const others = domains.filter(({ domain }) => domain !== name);
    const taken = domains.find(({ domain }) => domain === name);
    await server.run(["docker", "volume", "create", "unrelated"]);
    const inspect = "{{.Id}} {{.State.StartedAt}}";
    const read = () => server.run(["docker", "inspect", "-f", inspect, "pier-other-web-1"]);
    const before = await read();

    // The name leads to another stack now.
    const pretending = {
      ...pier,
      listDomains: async () =>
        taken === undefined ? others : [...others, { ...taken, service_id: other }],
    };
    await expect(provision(pretending)).rejects.toThrow(
      "ui.knit-arcade.win already leads to another service",
    );
    await provision();
    expect(await read()).toBe(before);
    expect((await pier.findStack("other"))?.status).toBe("running");
    const volumes = await server.run(["docker", "volume", "ls", "-q"]);
    expect(volumes.split("\n")).toEqual(expect.arrayContaining(["other-files", "unrelated"]));
  });

  it("replaces a credential only on demand, and the service then refuses the old one", async () => {
    const { pier } = server;
    const replace = (credential: string) =>
      rotate({ pier, credential, mask: (value) => masked.add(value) });
    const before = await readEnvironment("knit-arcade-data");
    const postgres = ["docker", "inspect", "-f", "{{.State.StartedAt}}", `${DATA}-postgres-1`];
    const start = await server.run(postgres);

    expect(await replace("POSTGRES_API_PASSWORD")).toEqual(["knit-arcade-data"]);
    const after = await readEnvironment("knit-arcade-data");
    expect({ ...after, POSTGRES_API_PASSWORD: "" }).toEqual({
      ...before,
      POSTGRES_API_PASSWORD: "",
    });
    expect(masked).toContain(after["POSTGRES_API_PASSWORD"]);
    expect(await query("knit_api", "POSTGRES_API_PASSWORD", "select 1")).toBe("1");
    const old = `postgres://knit_api:${before["POSTGRES_API_PASSWORD"]}@10.87.10.2/knit_arcade`;
    await expect(
      server.run(["docker", "exec", `${DATA}-postgres-1`, "psql", old, "-c", "select 1"]),
    ).rejects.toThrow("password authentication failed");
    expect(await server.run(postgres)).toBe(start);

    await replace("STORAGE_BACKUP_PASSWORD");
    await store("BACKUP", "object", "copy", "/tmp/file", "storage/knit-arcade-backups/c.txt");
    await replace("ERRORS_API_TOKEN");
    const { ERRORS_API_TOKEN } = await readEnvironment("knit-arcade-errors");
    const ask = ["curl", "-s", "-o", "/dev/null", "-w", "%{http_code}", "-H"];
    const projects = "http://127.0.0.1:18080/api/projects";
    expect(await server.run([...ask, `authorization: Bearer ${ERRORS_API_TOKEN}`, projects])).toBe(
      "200",
    );
    await expect(replace("POSTGRES_ADMIN_PASSWORD")).rejects.toThrow("cannot be rotated");
  });

  it("refuses a token that is not valid, and changes nothing", async () => {
    const starts = await readStarts();
    await expect(provision(server.connect("wrong"))).rejects.toThrow("Pier refused the token");
    expect(await readStarts()).toBe(starts);
  });

  // [test:production-infrastructure/fr-008#1]
  it("comes back with its data after a crash and after a restart of the server", async () => {
    const running = [
      `${DATA}-postgres-1`,
      `${DATA}-valkey-1`,
      "pier-knit-arcade-storage-rustfs-1",
      "pier-knit-arcade-errors-rustrak-1",
      "pier-knit-arcade-static-caddy-1",
    ];
    const readHealth = async () => {
      const format = "{{.State.Health.Status}}";
      const states = await server.run(["docker", "inspect", "-f", format, ...running]);
      return new Set(states.split("\n"));
    };
    await query(...MIGRATIONS, "create table remembered as select 42 as answer");

    const count = () =>
      server.run(["docker", "inspect", "-f", "{{.RestartCount}}", `${DATA}-valkey-1`]);
    await server.run([
      "sh",
      "-c",
      `kill -9 $(docker inspect -f '{{.State.Pid}}' ${DATA}-valkey-1)`,
    ]);
    await expect.poll(count, { timeout: 30_000 }).toBe("1");

    await server.restart();
    await expect
      .poll(() => readHealth().catch(() => new Set()), { timeout: 180_000, interval: 1000 })
      .toEqual(new Set(["healthy"]));
    expect(await query(...MIGRATIONS, "select answer from remembered")).toBe("42");
    expect(await provision()).toEqual(
      expect.not.arrayContaining([expect.stringMatching("created")]),
    );
  });
});

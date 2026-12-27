import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { chmod, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import {
  createTicketKeys,
  derivePublicKey,
  signTicket,
  ticketPrivateKeySchema,
  ticketPublicKeysSchema,
  verifyTicket,
} from "@knit-arcade/game-tickets";
import {
  type ApplicationName,
  createPier,
  deploy,
  readDefinition,
  type Release,
} from "@knit-arcade/operations";
import { GenericContainer, type StartedTestContainer, Wait } from "testcontainers";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { parse } from "yaml";
import { z } from "zod";

import { GAMES } from "./counter/games.ts";
import { openPage } from "./counter/page.ts";
import { PLAYER, startPlatform } from "./counter/platform.ts";
import { type Server, startServer } from "./pier/server.ts";
import { createOperator, createRelease, findImages, provideStacks } from "./platform.ts";
import { buildStandIn } from "./stand-ins.ts";

const NODE =
  "node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33";
const MAIN = fileURLToPath(new URL("../../../apps/game-server/src/main.ts", import.meta.url));
const SERVER = fileURLToPath(new URL("./counter/server.ts", import.meta.url));
const WORKER = fileURLToPath(new URL("./counter/worker.ts", import.meta.url));
const MEGABYTE = 1024 ** 2;
const KEY_ID = "1";
const keys = createTicketKeys();
const credentials = {
  GAME_SERVER_CREDENTIAL: randomUUID(),
  TICKET_PUBLIC_KEY: derivePublicKey(keys.privateKey),
  ERRORS_GAME_SERVER_KEY: "0".repeat(32),
};

const environmentSchema = z.record(z.string(), z.string());
const definitionSchema = z.object({
  services: z.object({
    "game-server": z.object({
      environment: environmentSchema,
      networks: z.record(z.string(), z.object({ ipv4_address: z.string() })),
      volumes: z.unknown().optional(),
      mem_limit: z.string(),
      stop_grace_period: z.string(),
      cap_drop: z.array(z.string()),
      read_only: z.boolean(),
    }),
  }),
  networks: z.record(z.string(), z.object({ name: z.string(), external: z.boolean() })),
});
const { services, networks } = definitionSchema.parse(
  parse(await readDefinition("game-server.yaml")),
);
const service = services["game-server"];

/** The settings of the stack, with credentials of this test. The error tracking does not hear of it. */
function readSettings(): Record<string, string> {
  const { SENTRY_DSN: _, SENTRY_ENVIRONMENT: __, ...environment } = service.environment;
  return Object.fromEntries(
    Object.entries(environment).map(([name, value]) => [
      name,
      value.replaceAll(/\$\{(\w+)\}/g, (_match, key: string) =>
        z.string().parse(Reflect.get(credentials, key)),
      ),
    ]),
  );
}

function start(entry: string, environment: Record<string, string>) {
  const child = spawn(process.execPath, [entry], {
    env: environment,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const logs: string[] = [];
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding("utf8").on("data", (part) => void logs.push(String(part)));
  }
  const output = once(child, "close").then(() => logs.join(""));
  const exited = once(child, "exit").then(([code]) => z.number().nullable().parse(code));
  return { child, logs, output, exited };
}

/** Waits for the worker of each game, because the server is ready as soon as one game can be played. */
async function waitForGames(logs: readonly string[]): Promise<void> {
  await vi.waitFor(() => {
    const lines = logs.join("").split("\n");
    const ready = lines.filter((line) => line.includes("worker ready"));
    const missing = GAMES.filter((game) => !ready.some((line) => line.includes(`"${game}"`)));
    if (missing.length > 0) throw new Error(`No worker is ready for ${missing.join(", ")}`);
  }, 30_000);
}

/** A ticket for a paid session that says more about the player than it may. */
function createTicket(gameId: string): string {
  return signTicket(
    { sid: randomUUID(), gid: gameId, mod: gameId, major: 1, purpose: "start", ...PLAYER },
    {
      privateKey: ticketPrivateKeySchema.parse(keys.privateKey),
      keyId: KEY_ID,
      now: new Date(),
    },
  );
}

/** Builds the server with its games into files that need nothing else, and returns their directory. */
async function bundle(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "knit-game-server-"));
  await chmod(directory, 0o755);
  await build({
    configFile: false,
    logLevel: "error",
    ssr: { noExternal: true },
    build: {
      ssr: true,
      outDir: directory,
      rolldownOptions: {
        input: { server: SERVER, worker: WORKER },
        output: { entryFileNames: "[name].mjs" },
      },
    },
  });
  return directory;
}

// [test:game-server/fr-001#1]
describe("A game is added to the server without access to a store or a player", () => {
  it("in a stack that only reaches the port of the API for other processes", async () => {
    expect(Object.keys(service.networks)).toEqual(["internal"]);
    expect(networks).toEqual({ internal: { name: "knit-arcade-internal", external: true } });
    expect(service.volumes).toBeUndefined();
    expect(service.read_only).toBe(true);
    expect(service.cap_drop).toEqual(["ALL"]);

    const { environment } = service;
    expect(Object.keys(environment).toSorted()).toEqual([
      "GAME_SERVER_CREDENTIAL",
      "GAME_SERVER_PORT",
      "INTERNAL_API_URL",
      "PLATFORM_ORIGINS",
      "SENTRY_DSN",
      "SENTRY_ENVIRONMENT",
      "TICKET_PUBLIC_KEYS",
    ]);
    const api = z
      .object({
        services: z.object({
          api: z.object({
            environment: environmentSchema,
            networks: z.object({ internal: z.object({ ipv4_address: z.string() }) }),
          }),
        }),
      })
      .parse(parse(await readDefinition("api.yaml"))).services.api;
    const { INTERNAL_HOST: host, INTERNAL_PORT: port, TICKET_KEY_ID: keyId } = api.environment;
    expect(environment["INTERNAL_API_URL"]).toBe(`http://${host}:${port}`);
    expect(environment["PLATFORM_ORIGINS"]).toBe(api.environment["WEB_ORIGIN"]);
    expect(environment["TICKET_PUBLIC_KEYS"]).toBe(`{"${keyId}":"\${TICKET_PUBLIC_KEY}"}`);
    expect(service.networks["internal"]).not.toEqual(api.networks.internal);
  });

  it("by a release that replaces its container alone, and gives it no key to sign with", async () => {
    const stacks = [
      "migrations",
      "api",
      "game-server",
      "web",
      "sandbox",
      "memory-grid",
      "meteor-rush",
      "dungeon-run",
      "ui",
      "jobs",
      "data",
    ]
      .concat("errors", "storage")
      .map((name) => ({ id: name, name: `knit-arcade-${name}`, status: "running" }));
    const owned = new Map<string, Record<string, string>>([
      ["data", { TICKET_PRIVATE_KEY: keys.privateKey, GAME_SERVER_CREDENTIAL: "credential" }],
      ["errors", { ERRORS_GAME_SERVER_KEY: "errors-key" }],
    ]);
    const changes: { path: string; body: unknown }[] = [];
    const answer = (path: string): unknown => {
      const [, kind, id = "", action] = path.split("/");
      if (path === "/stacks") return stacks;
      if (kind === "stacks") {
        return { ...stacks.find((stack) => stack.id === id), yaml: "services: {}\n" };
      }
      if (path === "/system/metrics") {
        const disk = { mount: "/", total: 100 * 1024 ** 3, available: 50 * 1024 ** 3 };
        return { memory_total: 1, memory_used: 0, disks: [disk] };
      }
      if (action === "env") return owned.get(id) ?? {};
      if (action === "deployments") return { status: "success", build_log: null };
      if (action === "deploy") return { deployment_id: "1" };
      if (action === "git") {
        return {
          git_repo_url: null,
          build_strategy: null,
          root_path: null,
          compose_path: null,
          deploy_strategy: "",
          git_tag_pattern: null,
          last_deployed_tag: null,
        };
      }
      return path === "/domains" ? [] : { id: "domain" };
    };
    const pier = createPier({
      url: "https://pier.example",
      token: "token",
      fetch: async ({ pathname }, { method, body }) => {
        const path = pathname.slice("/api/v1".length);
        if (method !== "GET") changes.push({ path, body: body && JSON.parse(body) });
        const isList = path === "/domains" && method === "GET";
        return Response.json(path === "/domains" && !isList ? { id: "domain" } : answer(path));
      },
    });
    const entry = { commit: "0".repeat(40), image: "image" };
    const release: Release = {
      version: "v1.0.0",
      commit: entry.commit,
      applications: {
        api: entry,
        "game-server": entry,
        web: entry,
        sandbox: entry,
        ui: entry,
        jobs: entry,
      },
    };
    const masked: string[] = [];
    const deployments = await deploy({
      pier,
      release,
      applications: ["game-server"],
      mask: (value) => void masked.push(value),
    });
    expect(deployments).toMatchObject([{ application: "game-server", result: "deployed" }]);

    const touched = changes
      .map(({ path }) => path.split("/"))
      .filter(([, kind]) => kind !== "domains")
      .map(([, , id]) => id);
    expect(new Set(touched)).toEqual(new Set(["game-server"]));
    const environment = changes.find(({ path }) => path.endsWith("/env"))?.body;
    expect(environment).toMatchObject({
      env: {
        GAME_SERVER_CREDENTIAL: "credential",
        TICKET_PUBLIC_KEY: credentials.TICKET_PUBLIC_KEY,
        ERRORS_GAME_SERVER_KEY: "errors-key",
      },
    });
    expect(JSON.stringify(changes)).not.toContain(keys.privateKey);
    expect(masked).toContain(keys.privateKey);

    // What it got is the other half of the key of the API.
    const publicKeys = ticketPublicKeysSchema.parse(readSettings()["TICKET_PUBLIC_KEYS"]);
    expect(verifyTicket(createTicket("counter"), { publicKeys, now: new Date() })).toMatchObject({
      claims: { gid: "counter" },
    });
  });

  it("and does not start with an incomplete setting, which it names", async () => {
    const settings = readSettings();
    const names = Object.keys(settings);
    expect(names).toHaveLength(5);
    for (const name of names) {
      const { [name]: _, ...others } = settings;
      const { output, exited } = start(MAIN, others);
      // oxlint-disable-next-line eslint/no-await-in-loop -- one start after the other
      expect(await exited, name).toBe(1);
      // oxlint-disable-next-line eslint/no-await-in-loop -- one start after the other
      const said = await output;
      expect(said).toContain("Invalid configuration");
      expect(said).toContain(name);
      expect(said).not.toContain(credentials.GAME_SERVER_CREDENTIAL);
    }
  });

  it("and passes on nothing that a ticket or an answer says about a player", async () => {
    await using platform = await startPlatform();
    const port = 4180;
    const server = start(SERVER, {
      ...readSettings(),
      GAME_SERVER_PORT: String(port),
      INTERNAL_API_URL: `http://127.0.0.1:${platform.port}`,
      LOG_LEVEL: "debug",
    });
    try {
      await expect
        .poll(
          () =>
            fetch(`http://127.0.0.1:${port}/health/ready`).then(
              ({ ok }) => ok,
              () => false,
            ),
          {
            timeout: 30_000,
          },
        )
        .toBe(true);
      await waitForGames(server.logs);
      const page = await openPage(`ws://127.0.0.1:${port}`, {
        gameId: "counter",
        mode: "paid",
        ticket: createTicket("counter"),
      });
      expect(await page.waitFor("welcome")).toMatchObject({ mode: "paid" });
      page.send({ type: "command", seq: 1, body: { kind: "win" } });
      await page.waitFor("ended");
      await expect.poll(() => platform.reports.at(-1)).toContain("/result");

      server.child.kill();
      const everything = [await server.output, ...page.texts, ...platform.reports].join("\n");
      expect(everything).toContain("listening");
      for (const value of Object.values(PLAYER)) expect(everything).not.toContain(String(value));
    } finally {
      server.child.kill("SIGKILL");
      await server.exited;
    }
  });
});

describe("The memory of the server in its container", () => {
  let directory: string;
  let platform: Awaited<ReturnType<typeof startPlatform>>;
  let container: StartedTestContainer | undefined;
  const logs: string[] = [];

  beforeAll(async () => {
    directory = await bundle();
    platform = await startPlatform();
    container = await new GenericContainer(NODE)
      .withCopyDirectoriesToContainer([{ source: directory, target: "/app" }])
      .withEnvironment({
        ...readSettings(),
        NODE_ENV: "production",
        INTERNAL_API_URL: `http://host.docker.internal:${platform.port}`,
      })
      .withExtraHosts([{ host: "host.docker.internal", ipAddress: "host-gateway" }])
      .withResourcesQuota({ memory: Number.parseInt(service.mem_limit, 10) / 1024 })
      .withUser("1000:1000")
      .withDroppedCapabilities("ALL")
      .withCommand(["node", "/app/server.mjs"])
      .withExposedPorts(4100)
      .withLogConsumer((stream) => stream.on("data", (line) => void logs.push(String(line))))
      .withWaitStrategy(Wait.forHttp("/health/ready", 4100))
      .start();
    await waitForGames(logs);
  });
  afterAll(async () => {
    await container?.stop();
    await platform[Symbol.asyncDispose]();
    await rm(directory, { recursive: true });
  });

  const read = async (command: string): Promise<string> => {
    const { output, exitCode } = (await container?.exec(["sh", "-c", command])) ?? {};
    if (exitCode !== 0) throw new Error(`${command} failed: ${output}`);
    return output?.trim() ?? "";
  };
  /** The resident memory of each process of Node.js in megabytes, by its game. The server has none. */
  const measure = async () => {
    const lines = await read(
      "for process in /proc/[0-9]*; do echo \"$(tr '\\0' ' ' <$process/cmdline) $(cut -d ' ' -f 2 $process/statm)\"; done 2>/dev/null; true",
    );
    const sizes = lines.split("\n").flatMap((line): [string, number][] => {
      const [, name, game = "", pages] =
        /\/(server|worker)\.mjs (?:(\w+) )?\s*(\d+)$/.exec(line) ?? [];
      return name === undefined ? [] : [[game || name, (Number(pages) * 4096) / MEGABYTE]];
    });
    return new Map(sizes);
  };
  const connect = (gameId: string) => {
    const address = `ws://${container?.getHost()}:${container?.getMappedPort(4100)}`;
    return openPage(address, { gameId, mode: "paid", ticket: createTicket(gameId) });
  };

  it("is far below its limits with 150 sessions of three games", async () => {
    const idle = await measure();
    expect([...idle.keys()].toSorted()).toEqual([...GAMES, "server"].toSorted());
    const pages = await Promise.all(
      Array.from({ length: 150 }, (_, index) => connect(GAMES[index % GAMES.length] ?? "")),
    );
    await Promise.all(pages.map((page) => page.waitFor("welcome")));
    for (const page of pages)
      page.send({ type: "command", seq: 1, body: { kind: "add", amount: 9 } });
    await Promise.all(pages.map((page) => page.waitFor("ack")));

    const busy = await measure();
    // Shared pages count for each process, so the container has less.
    const total = [...busy.values()].reduce((sum, size) => sum + size, 0);
    console.info({ idle, busy, total });
    for (const size of busy.values()) expect(size).toBeLessThan(128);
    expect(total).toBeLessThan(384);
    for (const page of pages) page.send({ type: "exit" });
    await Promise.all(pages.map((page) => page.waitFor("bye")));
  });

  it("does not end the server when a module allocates buffers, which no limit of its heap covers", async () => {
    const [broken, neighbour] = await Promise.all([connect("second"), connect("third")]);
    await Promise.all([broken.waitFor("welcome"), neighbour.waitFor("welcome")]);
    broken.send({ type: "command", seq: 1, body: { kind: "buffer" } });
    expect(await broken.waitFor("bye")).toMatchObject({ reason: "failed" });
    neighbour.send({ type: "command", seq: 1, body: { kind: "win" } });
    expect(await neighbour.waitFor("ended")).toMatchObject({ outcome: "completed" });
    // Docker passes the log on later than the server answers the page.
    await expect.poll(() => logs.join(""), { timeout: 10_000 }).toContain("module_crash");
  });
});

/** Stays connected like a page, and prints what the server says after a minute. */
const PROBE = `
  const socket = new WebSocket("wss://play.knit-arcade.win/v1/play", {
    headers: { origin: "https://knit-arcade.win" },
  });
  const send = (message) => socket.send(JSON.stringify(message));
  const startedAt = Date.now();
  socket.onclose = ({ code }) => {
    console.log("closed with " + code + " after " + (Date.now() - startedAt));
    process.exit(1);
  };
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.type === "welcome") {
      setInterval(() => send({ type: "ping" }), 5000);
      setTimeout(() => send({ type: "command", seq: 1, body: { kind: "add", amount: 7 } }), 61000);
    }
    if (message.type === "ack") {
      console.log("acknowledged " + message.seq);
      process.exit(0);
    }
  };
  socket.onopen = () => {
    send({ type: "hello", gameId: "counter", clientVersion: "1.0.0", mode: "demo" });
  };
`;

describe("The server behind the proxy of Pier", () => {
  let server: Server;
  let directory: string;

  beforeAll(async () => {
    directory = await bundle();
    const images = await findImages("placeholder.yaml", "data.yaml");
    server = await startServer({ images: [...images, NODE] });
    await provideStacks(server, {
      "knit-arcade-data": "running",
      "knit-arcade-errors": "credentials",
    });
    // What both entries share is in a directory of its own.
    const entries = await readdir(directory, { recursive: true, withFileTypes: true });
    const files = entries.filter((entry) => entry.isFile());
    await server.copy(
      files.map(({ parentPath, name }) => {
        const source = join(parentPath, name);
        return { source, target: `/games/app/${relative(directory, source)}` };
      }),
    );
    const dockerfile = [
      `FROM ${NODE}`,
      "COPY app /app",
      "USER 1000:1000",
      'CMD ["node", "/app/server.mjs"]',
    ].join("\n");
    const encoded = Buffer.from(dockerfile).toString("base64");
    await server.run(["sh", "-ec", `echo ${encoded} | base64 -d > /games/Dockerfile`]);
    await server.run("docker build --quiet --tag games:1 --tag games:2 /games".split(" "));
  });
  afterAll(async () => {
    await server[Symbol.asyncDispose]();
    await rm(directory, { recursive: true });
  });

  const release = async (version: string, image: string, applications: ApplicationName[]) => {
    const content = createRelease(version, { api: "api:1", "game-server": image });
    const deployments = await createOperator(server).start(content, applications);
    // The reason says more than the result if one of them fails.
    return deployments.map(({ result, reason }) => reason ?? result);
  };

  it("is released alone, and keeps a connection for more than 60 seconds", async () => {
    const { readStart, readImage } = createOperator(server);
    await buildStandIn(server, { image: "api:1" });
    expect(await release("v1.0.0", "games:1", ["api", "game-server"])).toEqual([
      "deployed",
      "deployed",
    ]);
    const others = ["api-api", "data-postgres", "data-valkey"];
    const readStarts = () =>
      Promise.all(others.map((name) => readStart(`pier-knit-arcade-${name}-1`)));
    const before = await readStarts();
    expect(await release("v1.0.1", "games:2", ["game-server"])).toEqual(["deployed"]);
    expect(await readImage("pier-knit-arcade-game-server-game-server-1")).toBe("games:2");
    expect(await readStarts()).toEqual(before);

    const target = ["--network", "host", "--add-host", "play.knit-arcade.win:127.0.0.1"];
    // No certificate of a public name can be ordered from here. Production has real ones.
    const trust = ["--env", "NODE_TLS_REJECT_UNAUTHORIZED=0"];
    const probe = ["docker", "run", "--rm", ...target, ...trust, "games:1", "node", "-e", PROBE];
    await expect(server.run(probe)).resolves.toContain("acknowledged 1");
  });
});

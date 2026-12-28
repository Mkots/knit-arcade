import { randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import { readFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";

import { createTicketKeys } from "@knit-arcade/game-tickets";
import { run } from "@knit-arcade/operations/run";
import { refuseProduction } from "@knit-arcade/test-services";

import {
  type AppliedLimits,
  judgeEnvironment,
  judgeGenerator,
  listProcessors,
  readProductionLimits,
  REFERENCE_PROCESSORS,
  SERVICE_NAMES,
} from "./conditions.ts";
import type { Judgement } from "./samples.ts";

const COMPOSE_FILE = fileURLToPath(new URL("../compose.yaml", import.meta.url));
const PROJECT = "knit-arcade-load";
const WEB_PORT = "4630";
const LOCAL = new Set(["localhost", "127.0.0.1"]);
const START_LIMIT_SECONDS = "180";

interface EnvironmentOptions {
  /** The address of the web application, on the computer where Docker runs. */
  readonly target: string;
  readonly commit: string;
  /** Others than those of production are for a rehearsal, and make the run invalid. */
  readonly processors?: string;
}

export interface Environment extends AsyncDisposable {
  readonly web: string;
  readonly gameServer: string;
  /** Not for the load. Only the preparation and the comparison at the end use it. */
  readonly databaseUrl: string;
  readonly media: string;
  /** Whether the environment and the generator are as a valid run needs them. */
  readonly conditions: readonly Judgement[];
  /** For the report. */
  readonly limits: Readonly<Record<string, string>>;
  readonly kill: (service: string) => Promise<void>;
  /** Resolves when the service is ready. */
  readonly start: (service: string) => Promise<void>;
}

/** Refuses an address of production before anything else happens. */
export async function checkTarget(target: string): Promise<URL> {
  await refuseProduction(target);
  const url = new URL(target);
  if (url.origin !== target || url.protocol !== "http:" || url.port !== WEB_PORT) {
    throw new Error(`The address has to look like http://localhost:${WEB_PORT}`);
  }
  return url;
}

/** Builds the images of this checkout and starts them with the limits of production. */
export async function startEnvironment({
  target,
  commit,
  processors = REFERENCE_PROCESSORS,
}: EnvironmentOptions): Promise<Environment> {
  const { hostname } = await checkTarget(target);
  const { address } = await lookup(hostname, { family: 4 });
  const web = target;
  const gameServer = `ws://${hostname}:4631`;
  const media = `http://${hostname}:4633`;
  const password = randomBytes(24).toString("hex");
  const describeDatabase = (host: string): string =>
    `postgres://knit:${password}@${host}/knit_arcade`;
  const { privateKey, publicKey } = createTicketKeys();
  const environment = {
    LOAD_PROCESSORS: processors,
    LOAD_ADDRESS: address,
    LOAD_COMMIT: commit,
    DATABASE_PASSWORD: password,
    DATABASE_URL: describeDatabase("postgres:5432"),
    TICKET_PRIVATE_KEY: privateKey,
    TICKET_PUBLIC_KEY: publicKey,
    GAME_SERVER_CREDENTIAL: randomBytes(32).toString("base64url"),
    GATEWAY_KEY: randomBytes(32).toString("base64url"),
    WEB_ORIGIN: web,
    GAME_SERVER_URL: gameServer,
    MEDIA_ORIGIN: media,
  };
  const compose = (...options: readonly string[]): Promise<string> =>
    run("docker", ["compose", "--file", COMPOSE_FILE, ...options], { environment });
  const start = async (...services: readonly string[]): Promise<void> => {
    await compose("up", "--detach", "--wait", "--wait-timeout", START_LIMIT_SECONDS, ...services);
  };

  await using stack = new AsyncDisposableStack();
  await compose("build", "--quiet");
  // Also what an interrupted run left behind, because its database has another password.
  const remove = async (): Promise<void> => {
    await compose("down", "--volumes", "--timeout", "15");
  };
  await remove();
  stack.defer(remove);
  await start(...SERVICE_NAMES);

  const applied = await readAppliedLimits();
  const conditions = [
    ...judgeEnvironment(applied, await readProductionLimits()),
    judgeGenerator(await countOwnProcessors(hostname, processors)),
  ];
  const running = stack.move();
  return {
    web,
    gameServer,
    media,
    databaseUrl: describeDatabase(`${hostname}:4632`),
    conditions,
    limits: Object.fromEntries(
      applied.map(({ service, memory, processors: own }) => [
        service,
        `${memory / 1024 ** 2} MiB, processors ${own}`,
      ]),
    ),
    kill: async (service) => {
      await compose("kill", "--signal", "KILL", service);
    },
    start: (service) => start(service),
    [Symbol.asyncDispose]: () => running.disposeAsync(),
  };
}

/** The name that Compose gives the container of a service. */
export function nameContainer(service: string): string {
  return `${PROJECT}-${service}-1`;
}

/** Asks the kernel inside of each service, because not every Docker applies the processors that it accepts. */
async function readAppliedLimits(): Promise<AppliedLimits[]> {
  return Promise.all(
    SERVICE_NAMES.map(async (service) => {
      const files = ["/sys/fs/cgroup/memory.max", "/proc/self/status"];
      const output = await run("docker", ["exec", nameContainer(service), "cat", ...files]);
      const [memory = ""] = output.split("\n");
      // Without a limit, the kernel says `max`.
      return { service, memory: Number.parseInt(memory, 10) || 0, processors: findAllowed(output) };
    }),
  );
}

/** The processors that a program may use, from its status on Linux. */
function findAllowed(status: string): string {
  return /^Cpus_allowed_list:\s*(\S+)$/m.exec(status)?.[1] ?? "";
}

/** How many processors this program can use that the environment does not. */
async function countOwnProcessors(hostname: string, taken: string): Promise<number> {
  if (!LOCAL.has(hostname)) return availableParallelism();
  if (process.platform !== "linux") {
    // Docker runs in a virtual machine here, which has a fixed number of processors.
    const count = Number(await run("docker", ["info", "--format", "{{.NCPU}}"]));
    return availableParallelism() - count;
  }
  const status = await readFile("/proc/self/status", "utf8");
  const busy = new Set(listProcessors(taken));
  return listProcessors(findAllowed(status)).filter((processor) => !busy.has(processor)).length;
}

import { randomBytes } from "node:crypto";
import { setTimeout } from "node:timers/promises";

import { createPier, type Pier } from "@knit-arcade/operations";
import {
  GenericContainer,
  type StartedNetwork,
  type StartedTestContainer,
  Wait,
} from "testcontainers";
import { Agent, fetch } from "undici";
import { z } from "zod";

import { measure } from "../phases.ts";
import { nameImage } from "./image.ts";

const PORT = 8443;
/** The image only exists on this machine. */
const NEVER = { shouldPull: () => false };
/** The memory of the server of production. */
const MEMORY = { memory_total: 8 * 1024 ** 3, memory_used: 1024 ** 3 };
const tokenSchema = z.object({ token: z.string() });

/** A server with Pier that belongs to the caller. */
export interface Server extends AsyncDisposable {
  readonly pier: Pier;
  /** Talks to the same Pier with another token. */
  readonly connect: (token: string) => Pier;
  /** Asks Pier for what only its panel or GitHub does. */
  readonly request: (
    method: string,
    path: string,
    options?: { readonly body?: string; readonly headers?: Record<string, string> },
  ) => Promise<unknown>;
  /** Runs a command on the server, and returns its output. */
  readonly run: (command: readonly string[]) => Promise<string>;
  /** Puts files of this machine on the server. */
  readonly copy: (files: readonly { source: string; target: string }[]) => Promise<void>;
  /** Restarts the machine without a warning to its services. */
  readonly restart: () => Promise<void>;
}

interface ServerOptions {
  /** Servers in the same network reach what else is in it. */
  readonly network?: StartedNetwork;
  /** What the tests need from a registry. */
  readonly images: readonly string[];
}

/** Starts an empty server. Only the images are there already, so that no test waits for a registry. */
export async function startServer({ network, images }: ServerOptions): Promise<Server> {
  const server = await measure("start a server", async () =>
    startContainer(await nameImage(), network),
  );
  await measure("pull the images of a server", () => pullImages(server, images));
  return server;
}

/**
 * Pulls before anything else uses an image, because Docker refuses a second pull of the same one at the same time. A registry
 * that does not answer once says nothing about the tests, and the digests make sure that the content is the same.
 */
async function pullImages(server: Server, images: readonly string[]): Promise<void> {
  const pull = async (image: string, attempts = 3): Promise<void> => {
    try {
      await server.run(["docker", "pull", "--quiet", image]);
    } catch (error) {
      if (attempts === 1) throw error;
      console.warn(`${image} could not be pulled, and is tried again`);
      await setTimeout(2000);
      await pull(image, attempts - 1);
    }
  };
  await Promise.all([...new Set(images)].map((image) => pull(image)));
}

/** The end of what Pier wrote. It names the reason of a failure, which its interface does not. */
async function readLog(container: StartedTestContainer): Promise<string> {
  const log = await container.logs({ tail: 20 });
  // The log of a container that runs has no end.
  const timer = globalThis.setTimeout(() => log.destroy(), 2000);
  const chunks: string[] = [];
  log.on("data", (chunk) => chunks.push(String(chunk)));
  await new Promise((resolve) => log.once("close", resolve));
  clearTimeout(timer);
  return chunks.join("");
}

async function startContainer(imageName: string, network?: StartedNetwork): Promise<Server> {
  const image = new GenericContainer(imageName).withPullPolicy(NEVER);
  if (network) image.withNetwork(network);
  const container = await image
    .withPrivilegedMode()
    .withExposedPorts(PORT)
    .withWaitStrategy(Wait.forHttp("/api/v1/health", PORT).usingTls().allowInsecure())
    .withStartupTimeout(120_000)
    .start();

  const locate = () => `https://${container.getHost()}:${container.getMappedPort(PORT)}`;
  const url = locate();
  // The certificate of a new Pier is signed by itself.
  const dispatcher = new Agent({ connect: { rejectUnauthorized: false } });
  const token = await createToken(url, dispatcher);

  const connect = (secret: string): Pier => {
    const pier = createPier({
      url,
      token: secret,
      // Docker chooses another port after a restart.
      fetch: ({ pathname, search }, options) =>
        fetch(new URL(pathname + search, locate()), { ...options, dispatcher }),
    });
    // The limits of the services are higher than what they use here, so a smaller machine can run the tests.
    const readMetrics = async () => ({ ...(await pier.readMetrics()), ...MEMORY });
    // Pier does not say why a stack failed, and its files are gone with the server. An image that could not be loaded leaves no trace
    // in the log of Docker, so ask for the missing ones once more.
    const findStack = async (name: string) => {
      const stack = await pier.findStack(name);
      if (stack?.status === "failed") {
        const directory = `/opt/pier/data/stacks/pier-${name}`;
        const search = `grep -E 'level=(warning|error)' /var/log/dockerd.log | tail -n 5
          cd ${directory} && timeout 20 docker compose --progress plain pull --policy missing 2>&1 | tail -n 10
          docker ps --all --format '{{.Names}}: {{.Status}}'`;
        const { output } = await container.exec(["sh", "-c", search]);
        console.warn(
          `${name} failed. Docker says:\n${output}\nPier says:\n${await readLog(container)}`,
        );
      }
      return stack;
    };
    return { ...pier, readMetrics, findStack };
  };

  return {
    pier: connect(token),
    connect,
    async request(method, path, { body, headers = {} } = {}) {
      const response = await fetch(`${locate()}/api/v1${path}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          ...headers,
        },
        ...(body === undefined ? {} : { body }),
        dispatcher,
      });
      if (!response.ok) throw new Error(`Pier answered ${response.status} to ${path}`);
      return response.json();
    },
    async run(command) {
      const { exitCode, output } = await container.exec([...command]);
      if (exitCode !== 0) throw new Error(`${command.join(" ")} failed\n${output}`);
      return output.trim();
    },
    copy: (files) => container.copyFilesToContainer([...files]),
    restart: () => container.restart(),
    async [Symbol.asyncDispose]() {
      await dispatcher.destroy();
      await container.stop({ removeVolumes: true });
    },
  };
}

/** Does what the owner does once in the panel of Pier. */
async function createToken(url: string, dispatcher: Agent): Promise<string> {
  const password = randomBytes(16).toString("hex");
  const owner = { username: "owner", email: "owner@example.com", password, token: "" };
  let cookie = "";
  const send = async (path: string, body: unknown) => {
    const response = await fetch(`${url}/api/v1${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify(body),
      dispatcher,
    });
    if (!response.ok) throw new Error(`Pier answered ${response.status} to ${path}`);
    const cookies = response.headers.getSetCookie().map((value) => value.split(";", 1)[0]);
    if (cookies.length > 0) cookie = cookies.join("; ");
    return response.json();
  };
  await send("/auth/setup", owner);
  await send("/auth/login", owner);
  return tokenSchema.parse(await send("/account/tokens", { name: "tests" })).token;
}

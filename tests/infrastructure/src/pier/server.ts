import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

import { createPier, type Pier } from "@knit-arcade/operations";
import { GenericContainer, Wait } from "testcontainers";
import { Agent, fetch } from "undici";
import { z } from "zod";

const PORT = 8443;
const tokenSchema = z.object({ token: z.string() });

/** A server with Pier that belongs to the caller. */
export interface Server extends AsyncDisposable {
  readonly pier: Pier;
  /** Runs a command on the server, and returns its output. */
  readonly run: (command: readonly string[]) => Promise<string>;
}

export async function startServer(): Promise<Server> {
  // Without a name of its own, a build that fails would leave the tests with an earlier image.
  const image = await GenericContainer.fromDockerfile(
    fileURLToPath(new URL(".", import.meta.url)),
  ).build();
  const container = await image
    .withPrivilegedMode()
    .withExposedPorts(PORT)
    .withWaitStrategy(Wait.forHttp("/api/v1/health", PORT).usingTls().allowInsecure())
    .withStartupTimeout(120_000)
    .start();

  const url = `https://${container.getHost()}:${container.getMappedPort(PORT)}`;
  // The certificate of a new Pier is signed by itself.
  const dispatcher = new Agent({ connect: { rejectUnauthorized: false } });
  const token = await createToken(url, dispatcher);

  return {
    pier: createPier({
      url,
      token,
      fetch: (target, options) => fetch(target, { ...options, dispatcher }),
    }),
    async run(command) {
      const { exitCode, output } = await container.exec([...command]);
      if (exitCode !== 0) throw new Error(`${command.join(" ")} failed\n${output}`);
      return output.trim();
    },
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

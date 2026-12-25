import { createHash, randomUUID } from "node:crypto";
import { cp, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { readDefinition, run, uploadMaps } from "@knit-arcade/operations";
import { GenericContainer, type StartedTestContainer, Wait } from "testcontainers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { z } from "zod";

const repository = new URL("../../../", import.meta.url);
const inRepository = (path: string) => fileURLToPath(new URL(path, repository));

const definitionSchema = z.object({
  services: z.object({ rustrak: z.object({ image: z.string() }) }),
  configs: z.object({ rustrak: z.object({ content: z.string() }) }),
});
const TOKEN = "a".repeat(40);
const KEY = "b".repeat(32);

/** The address is part of the settings, so the port has to be known before the start. */
async function findPort(): Promise<number> {
  const server = createServer().listen(0);
  await new Promise((resolve) => {
    server.once("listening", resolve);
  });
  const { port } = z.object({ port: z.number() }).parse(server.address());
  await new Promise((resolve) => {
    server.close(resolve);
  });
  return port;
}

describe("The error tracking", () => {
  let tracker: StartedTestContainer | undefined;
  let address: string;
  let directory: string;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "knit-errors-"));
    const { services, configs } = definitionSchema.parse(
      parse(await readDefinition("errors.yaml")),
    );
    const values: Readonly<Record<string, string>> = {
      ERRORS_API_TOKEN: TOKEN,
      ERRORS_SANDBOX_KEY: KEY,
    };
    const settings = configs.rustrak.content.replaceAll(
      /\$\{(\w+):\?\}/g,
      (_, name: string) => values[name] ?? createHash("md5").update(name).digest("hex"),
    );
    const port = await findPort();
    address = `http://localhost:${port}`;
    tracker = await new GenericContainer(services.rustrak.image)
      .withExposedPorts({ container: 8080, host: port })
      .withEnvironment({
        PUBLIC_URL: address,
        SESSION_SECRET_KEY: "c".repeat(128),
        RUSTRAK_CONFIG: "/etc/rustrak.toml",
        RUSTRAK_TELEMETRY: "off",
      })
      .withCopyContentToContainer([{ content: settings, target: "/etc/rustrak.toml", mode: 0o644 }])
      .withWaitStrategy(Wait.forHttp("/health", 8080))
      .start();
  });
  afterAll(async () => {
    await tracker?.stop();
    await rm(directory, { recursive: true });
  });

  const read = async (path: string): Promise<unknown> => {
    const response = await fetch(address + path, { headers: { authorization: `Bearer ${TOKEN}` } });
    expect(response.status, path).toBe(200);
    return response.json();
  };

  it("names the original line of an error in a build without source maps", async () => {
    const assets = join(directory, "assets");
    const maps = join(directory, "maps");
    await cp(inRepository("apps/game-sandbox/dist/assets"), assets, { recursive: true });
    const script = inRepository("infrastructure/docker/take-maps.sh");
    const program = ["--filter=@knit-arcade/game-sandbox", "exec", "sh"];
    await run("pnpm", [...program, script, assets, join(maps, "sandbox")]);
    const files = await readdir(assets);
    expect(files.filter((file) => file.endsWith(".map"))).toEqual([]);
    await uploadMaps({ directory: maps, token: TOKEN, run, address });

    // The place in the build where the sandbox throws this.
    const file = files.find((name) => name.endsWith(".js")) ?? "";
    const code = await readFile(join(assets, file), "utf8");
    const lines = code.split("\n");
    const lineno = lines.findIndex((line) => line.includes("The page is incomplete")) + 1;
    const colno = (lines[lineno - 1] ?? "").indexOf("The page is incomplete");
    const url = `https://sandbox.knit-arcade.win/assets/${file}`;
    const [, id] = /debugId=([\da-f-]+)/.exec(code) ?? [];
    const send = async (event: string) => {
      const sent = await fetch(`${address}/api/3/envelope/?sentry_key=${KEY}`, {
        method: "POST",
        headers: { origin: "https://sandbox.knit-arcade.win" },
        body: [
          { event_id: event },
          { type: "event" },
          {
            event_id: event,
            platform: "javascript",
            exception: {
              values: [
                {
                  type: "Error",
                  value: "x",
                  stacktrace: { frames: [{ filename: url, lineno, colno }] },
                },
              ],
            },
            debug_meta: { images: [{ type: "sourcemap", code_file: url, debug_id: id }] },
          },
        ]
          .map((part) => JSON.stringify(part))
          .join("\n"),
      });
      expect(sent.status).toBe(200);
      expect(sent.headers.get("access-control-allow-origin")).toMatch(
        /^(?:\*|https:\/\/sandbox\.knit-arcade\.win)$/,
      );
    };
    // Rustrak processes the maps in the background after the upload, and looks at an error only when it arrives. So an early one
    // keeps the place in the build, and each attempt needs a new one.
    const report = async () => {
      const event = randomUUID().replaceAll("-", "");
      await send(event);
      const readEvent = () => read(`/api/projects/3/events/sentry/${event}`);
      await expect.poll(readEvent, { timeout: 10_000 }).toBeDefined();
      return JSON.stringify(await readEvent());
    };
    await expect
      .poll(report, { timeout: 60_000, interval: 1000 })
      .toContain('throw new Error(\\"The page is incomplete\\")');
  });
});

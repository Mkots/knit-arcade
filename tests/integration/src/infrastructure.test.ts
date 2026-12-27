import { execFile } from "node:child_process";
import { mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { expect, it } from "vitest";
import { z } from "zod";

const composeFile = fileURLToPath(new URL("../../../compose.yaml", import.meta.url));
const serviceSchema = z.object({ Service: z.string(), Health: z.string() });

// [test:engineering-foundation/fr-002#1]
it("starts all services in a healthy state, and keeps nothing of Valkey on disk", async () => {
  // The committed file in a project of its own, without ports that could be taken.
  await using directory = await mkdtempDisposable(join(tmpdir(), "knit-arcade-compose-"));
  const override = join(directory.path, "ports.yaml");
  await writeFile(
    override,
    "services:\n  postgres:\n    ports: !reset []\n  valkey:\n    ports: !reset []\n  mailpit:\n    ports: !reset []\n",
  );
  const compose = async (...args: string[]): Promise<string> => {
    const files = ["--file", composeFile, "--file", override];
    const project = ["--project-name", "knit-arcade-test"];
    const { stdout } = await promisify(execFile)("docker", [
      "compose",
      ...project,
      ...files,
      ...args,
    ]);
    return stdout.trim();
  };
  const valkey = (...args: string[]): Promise<string> =>
    compose("exec", "--no-TTY", "valkey", "valkey-cli", ...args);

  try {
    await compose("up", "--detach", "--wait");
    const services = (await compose("ps", "--format", "json"))
      .split("\n")
      .map((line) => serviceSchema.parse(JSON.parse(line)));
    expect(services.toSorted((a, b) => a.Service.localeCompare(b.Service))).toEqual([
      { Service: "mailpit", Health: "healthy" },
      { Service: "postgres", Health: "healthy" },
      { Service: "valkey", Health: "healthy" },
    ]);

    expect(await valkey("CONFIG", "GET", "save")).toBe("save");
    expect(await valkey("CONFIG", "GET", "appendonly")).toBe("appendonly\nno");
    await valkey("SET", "cached", "value");
    expect(await valkey("GET", "cached")).toBe("value");
    await compose("restart", "valkey");
    await compose("up", "--detach", "--wait");
    expect(await valkey("GET", "cached")).toBe("");
  } finally {
    await compose("down", "--volumes");
  }
});

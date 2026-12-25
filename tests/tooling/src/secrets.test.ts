import { mkdir, mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { describe, expect, it } from "vitest";

import { read, root, runTool } from "./repository.ts";

/** Scans a file with this content, using the committed rules. */
async function scan(
  content: string,
  path = "settings.txt",
): Promise<number | string | null | undefined> {
  await using directory = await mkdtempDisposable(join(tmpdir(), "knit-arcade-secrets-"));
  const file = join(directory.path, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, content);
  const { exitCode } = await runTool("betterleaks", [
    directory.path,
    "--config",
    join(root, ".betterleaks.toml"),
    "--redact",
  ]);
  return exitCode;
}

// [test:engineering-foundation/fr-026#1]
describe("The secret scan", () => {
  // The values are put together here, so that this file contains no secret.
  const password = ["Xk29v", "Qz7Lm4T"].join("");
  const token = ["ghp", "q8W3nT5vR2kY7mB4cX9zL6pD1fG0hJsA2eUi"].join("_");

  it.each([
    "settings.txt",
    ".env.example",
    ".github/workflows/ci.yml",
    "apps/api/src/config.ts",
    "packages/database/scripts/migrate.ts",
    "tests/e2e/src/setup.ts",
    "games/meteor-rush/src/main.ts",
    "infrastructure/games/local.json",
    "docs/product-brief.md",
  ])("finds a token in %s", async (path) => {
    expect(await scan(`TOKEN=${token}\n`, path)).toBe(1);
  });

  it("leaves the .env of a developer alone", async () => {
    expect(await scan(`TOKEN=${token}\n`, ".env")).toBe(0);
  });

  it("finds the password of a database", async () => {
    expect(await scan(`DATABASE_URL=postgres://admin:${password}@db.arcade.io:5432/x\n`)).toBe(1);
  });

  it("finds the local credentials when they are used for another machine", async () => {
    const credentials = ["knit", "knit"].join(":");
    expect(await scan(`DATABASE_URL=postgres://${credentials}@db.arcade.io:5432/x\n`)).toBe(1);
  });

  it("accepts the documented examples", async () => {
    expect(await scan(await read(".env.example"))).toBe(0);
  });
});

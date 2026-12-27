import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const PROGRAM = fileURLToPath(new URL("check-scripts.ts", import.meta.url));

interface Build {
  /** The scripts of each route. `__root__` has those of all pages. */
  readonly routes: Readonly<Record<string, readonly string[]>>;
  /** The size of each script in bytes. Its content cannot be compressed. */
  readonly scripts: Readonly<Record<string, number>>;
}

/** Runs the command on a build with these scripts. */
async function check({ routes, scripts }: Build) {
  await using directory = await mkdtempDisposable(join(tmpdir(), "knit-arcade-scripts-"));
  const assets = join(directory.path, "client/assets");
  const server = join(directory.path, "server/assets");
  await Promise.all([assets, server].map((path) => mkdir(path, { recursive: true })));
  for (const [name, size] of Object.entries(scripts)) {
    await writeFile(join(assets, name), randomBytes(size));
  }
  const children = Object.keys(routes).filter((id) => id !== "__root__");
  const manifest = Object.fromEntries(
    Object.entries(routes).map(([id, names]) => [
      id,
      {
        preloads: names.map((name) => `/assets/${name}`),
        ...(id === "__root__" && { children }),
      },
    ]),
  );
  await writeFile(join(server, "package.json"), '{ "type": "module" }');
  await writeFile(
    join(server, "_tanstack-start-manifest_v-test.js"),
    `export const tsrStartManifest = () => (${JSON.stringify({ routes: manifest })});`,
  );
  return await new Promise<{ exitCode: unknown; output: string; errors: string }>((resolve) => {
    execFile(process.execPath, [PROGRAM, directory.path], (error, output, errors) => {
      resolve({ exitCode: error?.code ?? 0, output, errors });
    });
  });
}

const SCRIPTS = { "entry.js": 100_000, "shared.js": 50_000, "page.js": 30_000 };

describe("The scripts of a page", () => {
  // [test:platform-quality/fr-013#1]
  it("fail above their budget with the page, the budget and the size", async () => {
    const { exitCode, output, errors } = await check({
      routes: {
        __root__: ["entry.js"],
        "/": ["shared.js", "page.js"],
        "/pages/$slug": ["shared.js", "page.js"],
        "/play/$gameId": ["shared.js", "page.js"],
      },
      scripts: SCRIPTS,
    });
    // The same 180 KB are too much for an editorial page only.
    expect(errors.trim()).toMatch(
      /^failed {2}\/pages\/\$slug \(editorial\): 180\.\d KB of 170\.0 KB$/,
    );
    expect(output).toMatch(/^passed {2}\/ \(lobby\): 180\.\d KB of 200\.0 KB$/m);
    expect(output).toMatch(/^passed {2}\/play\/\$gameId \(play\): 180\.\d KB of 220\.0 KB$/m);
    expect(exitCode).toBe(1);
  });

  it("count once, also if several routes name them", async () => {
    const { exitCode, output } = await check({
      routes: { __root__: ["entry.js", "shared.js"], "/wallet": ["shared.js", "page.js"] },
      scripts: SCRIPTS,
    });
    expect(output).toMatch(/^passed {2}\/wallet \(player\): 180\.\d KB/);
    expect(exitCode).toBe(0);
  });

  it("are not judged for an answer without a page", async () => {
    const { exitCode, output } = await check({
      routes: { __root__: ["entry.js"], "/robots.txt": [] },
      scripts: SCRIPTS,
    });
    expect(output).toBe("");
    expect(exitCode).toBe(0);
  });

  it("fail for a page without a type, and without a build", async () => {
    const unknown = await check({
      routes: { __root__: ["entry.js"], "/new": ["page.js"] },
      scripts: SCRIPTS,
    });
    expect(unknown.errors).toContain("The page /new has no type");
    expect(unknown.exitCode).toBe(1);

    const missing = await new Promise<string>((resolve) => {
      execFile(process.execPath, [PROGRAM, tmpdir()], (_error, _output, errors) => resolve(errors));
    });
    expect(missing).toContain("Run pnpm build first");
  });
});

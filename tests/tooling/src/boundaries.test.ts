import { cp, mkdir, mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { describe, expect, it } from "vitest";
import { z } from "zod";

import { read, root, runTool } from "./repository.ts";

const PACKAGES = [
  "apps/web",
  "apps/api",
  "apps/game-sandbox",
  "apps/game-server",
  "games/meteor-rush",
  "games/memory-grid",
  "games/dungeon-run",
  "games/meteor-rush/server",
  "games/memory-grid/server",
  "packages/contracts",
  "packages/database",
  "packages/game-protocol",
  "packages/game-sdk",
  "packages/game-host",
  "packages/game-tickets",
  "packages/play-protocol",
  "packages/ui",
  "tests/services",
];

const reportSchema = z.object({
  findings: z.array(z.object({ rule: z.string(), location: z.object({ path: z.string() }) })),
});

type Files = Readonly<Record<string, string>>;

/** Checks a repository with the committed rules, the parts of this one, and these files. */
async function findViolations(files: Files): Promise<string[]> {
  await using directory = await mkdtempDisposable(join(tmpdir(), "knit-arcade-boundaries-"));
  const write = async (path: string, content: string): Promise<void> => {
    await mkdir(dirname(join(directory.path, path)), { recursive: true });
    await writeFile(join(directory.path, path), content);
  };

  for (const path of ["fallow.toml", "tools/fallow-rules.jsonc"]) {
    await cp(join(root, path), join(directory.path, path));
  }
  await write("package.json", JSON.stringify({ name: "planted", private: true }));
  await write(
    "pnpm-workspace.yaml",
    "packages:\n  - apps/*\n  - games/*\n  - games/*/server\n  - packages/*\n  - tests/*\n",
  );
  for (const path of PACKAGES) {
    const name = path.slice(path.indexOf("/") + 1).replace("/", "-");
    const isServer = name.endsWith("-server") && path.startsWith("games/");
    await write(
      `${path}/package.json`,
      JSON.stringify({
        name: `@knit-arcade/${name}`,
        exports: isServer
          ? { ".": "./src/index.ts", "./messages": "./src/messages.ts" }
          : "./src/index.ts",
      }),
    );
    await write(`${path}/src/index.ts`, "export const value = 1;\n");
    if (isServer) await write(`${path}/src/messages.ts`, "export const message = 1;\n");
  }
  for (const [path, content] of Object.entries(files)) await write(path, content);

  const { exitCode, output } = await runTool(
    "fallow",
    ["architecture", "--format", "json", "--quiet"],
    directory.path,
  );
  const { findings } = reportSchema.parse(JSON.parse(output));
  expect(exitCode).toBe(findings.length === 0 ? 0 : 1);
  return findings.map(({ rule, location }) => `${rule} in ${location.path}`);
}

function importing(specifier: string): string {
  return `import * as other from "${specifier}";\nexport const value = other;\n`;
}

// [test:engineering-foundation/fr-023#1]
describe("The architecture", () => {
  it("accepts the intended imports", async () => {
    expect(
      await findViolations({
        "apps/web/src/index.ts": importing("@knit-arcade/game-host"),
        "apps/api/src/index.ts": importing("@knit-arcade/database"),
        "apps/game-server/src/index.ts": importing("@knit-arcade/memory-grid-server"),
        "games/meteor-rush/src/index.ts": importing("@knit-arcade/game-sdk"),
        "games/memory-grid/src/index.ts": importing("@knit-arcade/memory-grid-server/messages"),
        "games/memory-grid/server/src/index.ts": importing("./messages.ts"),
        "tests/services/src/index.ts": importing("@knit-arcade/game-tickets"),
        "packages/game-sdk/src/index.ts": importing("@knit-arcade/game-protocol"),
        "packages/game-host/src/index.ts": `${importing("@knit-arcade/game-protocol")}export * from "@knit-arcade/play-protocol";\n`,
      }),
    ).toEqual([]);
  });

  it.each([
    ["the web application imports a game", "apps/web", "@knit-arcade/meteor-rush"],
    ["the web application imports the database", "apps/web", "@knit-arcade/database"],
    ["the web application imports the API", "apps/web", "@knit-arcade/api"],
    ["a game imports another game", "games/meteor-rush", "@knit-arcade/dungeon-run"],
    ["a game imports an application", "games/meteor-rush", "@knit-arcade/web"],
    ["a game goes around the SDK", "games/memory-grid", "@knit-arcade/game-protocol"],
    ["a game imports the design system", "games/dungeon-run", "@knit-arcade/ui"],
    ["the SDK imports the host", "packages/game-sdk", "@knit-arcade/game-host"],
    ["the host imports the SDK", "packages/game-host", "@knit-arcade/game-sdk"],
    ["the SDK imports the play protocol", "packages/game-sdk", "@knit-arcade/play-protocol"],
    ["a game imports the play protocol", "games/memory-grid", "@knit-arcade/play-protocol"],
    ["the protocol imports the SDK", "packages/game-protocol", "@knit-arcade/game-sdk"],
    ["the protocol imports the host", "packages/game-protocol", "@knit-arcade/game-host"],
    ["the API imports a game", "apps/api", "@knit-arcade/meteor-rush"],
    ["the API imports the web application", "apps/api", "@knit-arcade/web"],
    ["the design system imports an application", "packages/ui", "@knit-arcade/web"],
    ["the database package imports the API", "packages/database", "@knit-arcade/api"],
    ["the contracts import an application", "packages/contracts", "@knit-arcade/api"],
    ["the contracts import a game", "packages/contracts", "@knit-arcade/memory-grid"],
    ["the protocol imports an application", "packages/game-protocol", "@knit-arcade/web"],
    ["the SDK imports an application", "packages/game-sdk", "@knit-arcade/game-sandbox"],
    ["the host imports an application", "packages/game-host", "@knit-arcade/web"],
    ["code of the product imports a test", "packages/game-sdk", "@knit-arcade/services"],
    ["the web application imports the tickets", "apps/web", "@knit-arcade/game-tickets"],
    ["a game imports the tickets", "games/dungeon-run", "@knit-arcade/game-tickets"],
    ["the tickets import the API", "packages/game-tickets", "@knit-arcade/api"],
    [
      "the web application imports the module of a game",
      "apps/web",
      "@knit-arcade/memory-grid-server",
    ],
    [
      "the web application imports the messages of a game",
      "apps/web",
      "@knit-arcade/memory-grid-server/messages",
    ],
    ["the API imports the module of a game", "apps/api", "@knit-arcade/memory-grid-server"],
    [
      "the contracts import the module of a game",
      "packages/contracts",
      "@knit-arcade/memory-grid-server",
    ],
    [
      "the host imports the module of a game",
      "packages/game-host",
      "@knit-arcade/memory-grid-server",
    ],
    [
      "a client imports the rules of its game",
      "games/memory-grid",
      "@knit-arcade/memory-grid-server",
    ],
    [
      "a client imports the messages of another game",
      "games/dungeon-run",
      "@knit-arcade/memory-grid-server/messages",
    ],
    [
      "a module imports the one of another game",
      "games/meteor-rush/server",
      "@knit-arcade/memory-grid-server",
    ],
    ["a module imports the SDK", "games/memory-grid/server", "@knit-arcade/game-sdk"],
    ["the Game Server imports a client", "apps/game-server", "@knit-arcade/memory-grid"],
    ["the Game Server imports the API", "apps/game-server", "@knit-arcade/api"],
    ["a file is reached by its path", "apps/web", "../../../games/meteor-rush/src/index.ts"],
  ])("refuses it when %s", async (_, importer, specifier) => {
    const path = `${importer}/src/index.ts`;
    expect(await findViolations({ [path]: importing(specifier) })).toEqual([
      `boundary-violation in ${path}`,
    ]);
  });

  it.each([
    ["a user interface framework in the protocol", "packages/game-protocol", "react"],
    ["a server framework in the protocol", "packages/game-protocol", "hono"],
    ["another user interface framework in the protocol", "packages/game-protocol", "vue"],
    ["a database client in the web application", "apps/web", "kysely"],
    ["another database client in the web application", "apps/web", "postgres"],
    ["a database client in a game", "games/dungeon-run", "pg"],
    ["a database client in the module of a game", "games/memory-grid/server", "pg"],
    ["a database client in the Game Server", "apps/game-server", "kysely"],
    ["a game engine in the API", "apps/api", "phaser"],
    ["a game engine in the design system", "packages/ui", "three"],
    ["a game engine in the web application", "apps/web", "phaser"],
    ["a game engine in a shared package", "packages/game-sdk", "pixi.js"],
    ["the engine of another game", "games/meteor-rush", "pixi.js"],
  ])("refuses %s", async (_, importer, specifier) => {
    const path = `${importer}/src/index.ts`;
    expect(await findViolations({ [path]: importing(specifier) })).toEqual([
      `policy-violation in ${path}`,
    ]);
  });

  it("refuses a cycle", async () => {
    const violations = await findViolations({
      "packages/ui/src/index.ts": 'export { first } from "./first.ts";\n',
      "packages/ui/src/first.ts":
        'import { second } from "./second.ts";\nexport const first = (): unknown => second;\n',
      "packages/ui/src/second.ts":
        'import { first } from "./first.ts";\nexport const second = (): unknown => first;\n',
    });
    expect(violations).toEqual(["circular-dependency in packages/ui/src/first.ts"]);
  });

  it("refuses a file that belongs to no part", async () => {
    expect(await findViolations({ "packages/new/src/index.ts": "export {};\n" })).toEqual([
      "boundary-coverage in packages/new/src/index.ts",
    ]);
  });

  it("lets the connection of games depend on nothing but schemas", async () => {
    const dependencies = await Promise.all(
      ["game-protocol", "game-sdk", "game-host", "play-protocol"].map(async (name) => {
        const manifest: unknown = JSON.parse(await read(`packages/${name}/package.json`));
        const schema = z.object({ dependencies: z.record(z.string(), z.string()) });
        return Object.keys(schema.parse(manifest).dependencies);
      }),
    );
    expect(new Set(dependencies.flat())).toEqual(
      new Set(["@knit-arcade/game-protocol", "@knit-arcade/play-protocol", "zod"]),
    );
  });

  it("keeps every game away from the database", async () => {
    const zones = (await read("fallow.toml")).matchAll(/^name = "(games\/.+)"$/gm);
    const [, rule] = (await read("tools/fallow-rules.jsonc")).split(
      '"database-access-in-the-backend"',
    );
    for (const [, zone] of zones) expect(rule).toContain(`"${zone}"`);
  });
});

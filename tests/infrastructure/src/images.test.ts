import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { findForbidden, run } from "@knit-arcade/operations";
import { describe, expect, it } from "vitest";

const repository = new URL("../../../", import.meta.url);
const read = (path: string) => readFile(new URL(path, repository), "utf8");

/** The instructions of each stage, with continued lines joined. */
function readStages(dockerfile: string) {
  const lines = dockerfile
    .replaceAll("\\\n", " ")
    .split("\n")
    .filter((line) => line !== "" && !line.startsWith("#"));
  const stages: { base: string; name: string; instructions: string[] }[] = [];
  for (const line of lines) {
    const [, base, name = ""] = /^FROM (\S+)(?: AS (\S+))?$/.exec(line) ?? [];
    if (base !== undefined) stages.push({ base, name, instructions: [] });
    else stages.at(-1)?.instructions.push(line);
  }
  return stages;
}

/** The instructions of a stage and of those that it starts from. */
function collect(stages: ReturnType<typeof readStages>, name: string): string[] {
  const stage = stages.find((candidate) => candidate.name === name);
  return stage === undefined ? [] : [...collect(stages, stage.base), ...stage.instructions];
}

/** Vite refuses a build while another one of the same project holds its lock. These builds write into directories of their own. */
const BUILD = ["exec", "vite", "build", "--bypass-lock"];

describe("The images of the applications", () => {
  // [test:production-infrastructure/fr-009#1]
  it.each(["api", "game-server", "cms", "web"])(
    "run %s without rights, from the committed lock file",
    async (name) => {
      const stages = readStages(await read("infrastructure/docker/application.Dockerfile"));
      // Docker reserves this name for a stage without any content.
      const names = new Set(["scratch", ...stages.map((stage) => stage.name)]);
      const bases = stages.map(({ base }) => base).filter((base) => !names.has(base));
      for (const base of bases) expect(base).toMatch(/@sha256:[\da-f]{64}$/);

      const build = collect(stages, `build-${name}`).join("\n");
      expect(build).toContain("pnpm install --frozen-lockfile");
      expect(build).toContain("deploy --prod");

      const final = collect(stages, name);
      expect(final.findLast((line) => line.startsWith("USER"))).toBe("USER 1000:1000");
      // Everything comes from the output of the build, or is named here.
      const copied = final.filter((line) => line.startsWith("COPY"));
      for (const line of copied) {
        expect(line).toMatch(
          new RegExp(`^COPY (--from=build-${name} /out/|infrastructure/games/)`),
        );
      }
      expect(await read(`infrastructure/stacks/${name}.yaml`)).toMatch(/^ {4}read_only: true$/m);
    },
  );

  // The image itself is only built for a release, which is too late to find this.
  it.each(["api", "game-server", "cms", "web"])(
    "give %s only packages that it needs in production",
    async (name) => {
      const directory = await mkdtemp(join(tmpdir(), "knit-packages-"));
      try {
        const words = ["deploy", "--prod", "--legacy", directory];
        await run("pnpm", [`--filter=@knit-arcade/${name}`, ...words]);
        const files = await readdir(join(directory, "node_modules"), { recursive: true });
        expect(files.length).toBeGreaterThan(0);
        expect(findForbidden(files.map((file) => `/app/node_modules/${file}`))).toEqual([]);
      } finally {
        await rm(directory, { recursive: true });
      }
    },
  );

  it("take the source maps away from the files for the browser", async () => {
    const stages = readStages(await read("infrastructure/docker/application.Dockerfile"));
    const build = collect(stages, "build-web").join("\n");
    expect(build).toMatch(/ build .*take-maps\.sh dist\/client\/assets \/maps .*deploy --prod/);
  });

  it("give the code of each release of the sandbox names of its own", async () => {
    const directory = await mkdtemp(join(tmpdir(), "knit-names-"));
    const build = async (release: string) => {
      const target = join(directory, release);
      const words = ["--filter=@knit-arcade/game-sandbox", ...BUILD];
      await run("pnpm", [...words, `--outDir=${target}`], {
        environment: { VITE_RELEASE: release },
      });
      return (await readdir(join(target, "assets"))).filter((name) => name.endsWith(".js"));
    };
    const first = await build("a");
    const second = await build("b");
    expect(first.length).toBeGreaterThan(0);
    expect(first.filter((name) => second.includes(name))).toEqual([]);
    await rm(directory, { recursive: true });
  });

  it("give the server of the web application the names of files that exist", async () => {
    // An image is built without the rules of git. A directory that they do not name is the same for the build.
    const directory = await mkdtemp(fileURLToPath(new URL("apps/web/check-", repository)));
    try {
      const words = ["--filter=@knit-arcade/web", ...BUILD];
      await run("pnpm", [...words, `--outDir=${directory}`]);
      const assets = await readdir(join(directory, "client/assets"));
      const server = join(directory, "server");
      const files = await readdir(server, { recursive: true });
      const code = await Promise.all(
        files
          .filter((name) => name.endsWith(".js"))
          .map((name) => readFile(join(server, name), "utf8")),
      );
      const styles = code.join("\n").match(/styles-[\w-]+\.css/g) ?? [];
      expect(styles.length).toBeGreaterThan(0);
      expect(styles.filter((name) => !assets.includes(name))).toEqual([]);
    } finally {
      await rm(directory, { recursive: true });
    }
  });

  it("only see the files that a build needs", async () => {
    const rules = (await read("infrastructure/docker/application.Dockerfile.dockerignore"))
      .split("\n")
      .filter((line) => line !== "" && !line.startsWith("#"));
    expect(rules[0]).toBe("*");
    // Later rules win, so the exclusion of secrets has to follow everything that is allowed.
    const lastAllowed = rules.findLastIndex((rule) => rule.startsWith("!"));
    expect(rules.indexOf("**/.env*")).toBeGreaterThan(lastAllowed);
  });
});

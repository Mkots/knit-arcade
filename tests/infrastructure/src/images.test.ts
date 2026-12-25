import { readFile } from "node:fs/promises";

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

describe("The images of the applications", () => {
  // [test:production-infrastructure/fr-009#1]
  it.each(["api", "web"])("run %s without rights, from the committed lock file", async (name) => {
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
      expect(line).toMatch(new RegExp(`^COPY (--from=build-${name} /out/|infrastructure/games/)`));
    }
    expect(await read(`infrastructure/stacks/${name}.yaml`)).toMatch(/^ {4}read_only: true$/m);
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

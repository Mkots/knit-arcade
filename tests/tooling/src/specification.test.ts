import { execFile } from "node:child_process";
import { mkdir, mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { describe, expect, it } from "vitest";

import { root } from "./repository.ts";

type Files = Readonly<Record<string, string>>;

const DESIGNED = "**Status**: Draft. Designed, not implemented. Review by a person is open";
// Put together here, so that Specknit does not take these samples for tags of this repository.
const id = (kind: string, name: string, revision = 1) => `${kind}:${name}#${revision}`;
const tag = (kind: string, name: string, revision?: number) => `// [${id(kind, name, revision)}]\n`;

function specify(group: string, mark: string, needs = "impl, test"): string {
  const requirements = ["FR-001", "FR-002"].map(
    (name) =>
      `#### ${name}: Name\n\n\`${id("req", `${group}/${name.toLowerCase()}`)}\`\n\nIt MUST work.\n\nNeeds: ${needs}\n`,
  );
  return `# Feature Specification: Name\n\n${mark}\n\n## Requirements\n\n${requirements.join("\n")}`;
}

const scenarios = (test: string) =>
  `# Scenarios\n\n| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |\n|---|---|---|---|---|---|---|---|\n| It works | success | yes | FR-001 | | test:${test} | | no |\n`;

/** A feature with everything, and one that is only designed. */
const PROJECT: Files = {
  "specs/001-built/spec.md": specify("built", "**Status**: Implemented"),
  "specs/002-planned/spec.md": specify("planned", DESIGNED),
  "specs/002-planned/scenarios.md": scenarios("planned/fr-001"),
  "src/built.ts": `${tag("impl", "built/fr-001")}export const a = 1;\n${tag("impl", "built/fr-002")}export const b = 1;\n`,
  "src/built.test.ts": `${tag("test", "built/fr-001")}it("a", () => {});\n${tag("test", "built/fr-002")}it("b", () => {});\n`,
};

async function check(command: "trace" | "gate", files: Files) {
  await using directory = await mkdtempDisposable(join(tmpdir(), "knit-arcade-specification-"));
  await mkdir(join(directory.path, ".specify"));
  for (const [path, content] of Object.entries({ ...PROJECT, ...files })) {
    await mkdir(dirname(join(directory.path, path)), { recursive: true });
    await writeFile(join(directory.path, path), content);
  }
  const env = { PATH: `${root}node_modules/.bin:${process.env["PATH"]}` };
  const script = `${root}tests/tooling/src/specification.ts`;
  // Waits, because the directory is removed afterwards.
  return await new Promise<{ passed: boolean; output: string }>((resolve) => {
    execFile(
      process.execPath,
      [script, command],
      { cwd: directory.path, env },
      (error, stdout, stderr) => {
        resolve({ passed: error === null, output: stdout + stderr });
      },
    );
  });
}

describe("The check of the specification", () => {
  // [test:engineering-foundation/fr-027#1]
  it("demands nothing of a requirement that is marked as not implemented", async () => {
    const designed = await check("trace", {});
    expect(designed.output).toContain("2 requirements are demanded, 2 are marked");
    expect(designed.passed).toBe(true);

    const partly = await check("trace", {
      "specs/002-planned/spec.md": specify("planned", "**Not implemented yet**: FR-002"),
      "src/planned.ts": `${tag("impl", "planned/fr-001")}export const a = 1;\n`,
      "src/planned.test.ts": `${tag("test", "planned/fr-001")}it("a", () => {});\n`,
    });
    expect(partly.output).toContain("3 requirements are demanded, 1 are marked");
    expect(partly.passed).toBe(true);
  });

  // [test:engineering-foundation/fr-027-refused#1]
  it.each<[string, Files, string]>([
    [
      "code is missing in a feature without a mark",
      { "src/built.ts": `${tag("impl", "built/fr-001")}export const a = 1;\n` },
      `needs ${id("impl", "built/fr-002")}`,
    ],
    [
      "a test is missing in a feature without a mark",
      { "src/built.test.ts": `${tag("test", "built/fr-001")}it("a", () => {});\n` },
      `needs ${id("test", "built/fr-002")}`,
    ],
    [
      "a finished feature is marked as designed",
      { "specs/001-built/spec.md": specify("built", DESIGNED) },
      "is marked as not implemented yet, and has",
    ],
    [
      "a requirement has code and is still marked",
      { "src/planned.ts": `${tag("impl", "planned/fr-001")}export const a = 1;\n` },
      `${id("req", "planned/fr-001")} is marked as not implemented yet`,
    ],
    [
      "code of a marked requirement has another revision",
      { "src/planned.ts": `${tag("impl", "planned/fr-001", 2)}export const a = 1;\n` },
      id("impl", "planned/fr-001", 2),
    ],
    [
      "a requirement that is not listed has no code",
      { "specs/002-planned/spec.md": specify("planned", "**Not implemented yet**: FR-002") },
      `needs ${id("impl", "planned/fr-001")}`,
    ],
    [
      "the list has an unknown name",
      {
        "specs/002-planned/spec.md": specify(
          "planned",
          "**Not implemented yet**: FR-001, FR-002, FR-009",
        ),
      },
      '"fr-009" is marked as not implemented yet, and does not exist',
    ],
    [
      "the mark stands below the head of the specification",
      {
        "specs/002-planned/spec.md": `${specify("planned", "**Status**: Draft")}\n${DESIGNED}\n`,
      },
      `needs ${id("impl", "planned/fr-001")}`,
    ],
    [
      "a marked requirement relies on one that does not exist",
      {
        "specs/002-planned/spec.md": specify("planned", DESIGNED, "impl, test, req:built/fr-009"),
      },
      "built/fr-009",
    ],
  ])("fails if %s", async (_, files, message) => {
    const { passed, output } = await check("trace", files);
    expect(output).toContain(message);
    expect(passed).toBe(false);
  });

  it("gives the verdict by the same rules, and accepts no missing report", async () => {
    const { passed, output } = await check("gate", {});
    const problems = output.split("\n").filter((line) => line.startsWith("✘"));
    expect(problems).toEqual([expect.stringContaining("reports.missing")]);
    expect(passed).toBe(false);

    const mistaken = await check("gate", {
      "specs/002-planned/scenarios.md": scenarios("planned/fr-007"),
    });
    expect(mistaken.output).toContain("scenarios.unclear");
  });
});

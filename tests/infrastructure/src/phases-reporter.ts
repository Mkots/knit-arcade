import { appendFile, readFile, rm } from "node:fs/promises";
import { basename } from "node:path";

import type { Reporter, TestModule } from "vitest/node";
import { z } from "zod";

import { PHASES_FILE } from "./phases.ts";

const phaseSchema = z.object({ phase: z.string(), seconds: z.number() });
type Phase = z.infer<typeof phaseSchema>;

const SHOWN = 15;

/** A table of the slowest phases. It only has names from the source, and never the output of a command. */
export function renderPhases(phases: readonly Phase[]): string {
  const rows = phases
    .toSorted((a, b) => b.seconds - a.seconds)
    .slice(0, SHOWN)
    .map(({ phase, seconds }) => `| ${phase.replaceAll("|", "\\|")} | ${seconds.toFixed(1)} |`);
  return ["| Phase | Seconds |", "|---|---:|", ...rows, ""].join("\n");
}

/** The tests of a file, and what its hooks took. */
function readModule(module: TestModule): Phase[] {
  const file = basename(module.moduleId, ".test.ts");
  const tests = [...module.children.allTests()].map((test) => ({
    phase: `${file}: ${test.name}`,
    seconds: (test.diagnostic()?.duration ?? 0) / 1000,
  }));
  return [{ phase: `${file}, all of it`, seconds: module.diagnostic().duration / 1000 }, ...tests];
}

/** Shows in the summary of GitHub Actions where the time went. It has no influence on the result. */
// [impl:fast-verification/fr-006#1]
export function createPhasesReporter(): Reporter {
  return {
    async onTestRunStart() {
      await rm(PHASES_FILE, { force: true });
    },
    async onTestRunEnd(modules) {
      const summary = process.env["GITHUB_STEP_SUMMARY"];
      if (summary === undefined) return;
      const lines = (await readFile(PHASES_FILE, "utf8").catch(() => "")).split("\n");
      const phases = lines.filter(Boolean).map((line) => phaseSchema.parse(JSON.parse(line)));
      const table = renderPhases([...phases, ...modules.flatMap(readModule)]);
      console.log(table);
      await appendFile(summary, `### Slowest phases of the infrastructure tests\n\n${table}`);
    },
  };
}

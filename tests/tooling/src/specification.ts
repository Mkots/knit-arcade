/**
 * Runs `specknit trace` or `specknit gate` and leaves out what only says that a requirement is not implemented yet. A specification
 * marks such requirements itself, see CONTRIBUTING.md. Everything that is not known to be harmless counts.
 */
import { execFile } from "node:child_process";
import { appendFile, readFile } from "node:fs/promises";

import { z } from "zod";

const traceSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      origin: z.enum(["spec", "code"]),
      location: z.object({ file: z.string(), line: z.number() }),
      needs: z.array(z.object({ ref: z.string(), resolvedTo: z.array(z.string()) })),
      defective: z.boolean(),
      defects: z.array(
        z.object({ kind: z.string(), ref: z.string().nullish(), message: z.string() }),
      ),
    }),
  ),
  problems: z.array(z.unknown()),
});
const findingSchema = z.object({
  code: z.string(),
  kind: z.string(),
  requirement: z.string().nullish(),
  message: z.string(),
  file: z.string().nullish(),
  line: z.number().nullish(),
  notes: z.array(z.string()).default([]),
});
const gateSchema = z.object({
  version: z.literal(1),
  findings: z.array(findingSchema),
  warnings: z.array(findingSchema),
});

type Trace = z.infer<typeof traceSchema>;
type Item = Trace["items"][number];
type Finding = z.infer<typeof findingSchema>;

interface Verdict {
  readonly problems: readonly string[];
  /** The number of findings that only say that something is not implemented yet. */
  readonly excused: number;
}

// [impl:engineering-foundation/fr-027#1]
const DESIGNED = /^\*\*Status\*\*: Draft\. Designed, not implemented\b/m;
const PENDING = /^\*\*Not implemented yet\*\*: (.+)$/m;
const CODE = /^(?:impl|test):/;

async function runSpecknit(args: readonly string[]): Promise<{ failed: boolean; json: unknown }> {
  return new Promise((resolve, reject) => {
    const options = { maxBuffer: 256 * 1024 * 1024 };
    execFile(
      "specknit",
      [...args, "--no-github-actions", "--json"],
      options,
      (error, stdout, stderr) => {
        try {
          resolve({ failed: error !== null, json: JSON.parse(stdout) });
        } catch {
          reject(new Error(`specknit gave no report. ${stderr}`, { cause: error }));
        }
      },
    );
  });
}

/** The names in the line about pending requirements, or `undefined` for a feature of which nothing is implemented. */
async function readPending(file: string): Promise<ReadonlySet<string> | undefined> {
  // Only what stands before the first section is about the whole feature.
  const [head = ""] = (await readFile(file, "utf8")).split(/^## /m);
  if (DESIGNED.test(head)) return undefined;
  const names = PENDING.exec(head)?.[1]?.split(",") ?? [];
  return new Set(names.map((name) => name.trim().toLowerCase()));
}

const nameOf = (item: Item) => item.id.replace(/^.*\/|#.*$/g, "");

/** Finds the requirements that wait for their implementation, and marks that are wrong. */
async function findWaiting({ items }: Trace): Promise<{ waiting: Set<string>; wrong: string[] }> {
  const waiting = new Set<string>();
  const wrong: string[] = [];
  const requirements = items.filter(({ origin }) => origin === "spec");
  const files = Map.groupBy(requirements, ({ location }) => location.file);
  for (const [file, inFile] of files) {
    // oxlint-disable-next-line no-await-in-loop -- The order of the messages stays the same.
    const pending = await readPending(file);
    const marked = inFile.filter((item) => pending?.has(nameOf(item)) ?? true);
    const known = new Set(marked.map(nameOf));
    for (const name of pending?.difference(known) ?? []) {
      wrong.push(`${file}: "${name}" is marked as not implemented yet, and does not exist`);
    }
    for (const { id, needs, location } of marked) {
      waiting.add(id);
      const tags = needs.flatMap(({ resolvedTo }) => resolvedTo).filter((tag) => CODE.test(tag));
      if (tags.length === 0) continue;
      wrong.push(
        `${location.file}:${location.line}: ${id} is marked as not implemented yet, and has ${tags.join(", ")}`,
      );
    }
  }
  return { waiting, wrong };
}

function judgeTrace(trace: Trace, waiting: ReadonlySet<string>): Verdict {
  const problems = trace.problems.map((problem) => JSON.stringify(problem));
  let excused = 0;
  for (const { id, location, defective, defects } of trace.items) {
    if (!defective) continue;
    const real = defects.filter(
      ({ kind, ref }) => !(waiting.has(id) && kind === "uncovered-need" && CODE.test(ref ?? "")),
    );
    excused += defects.length - real.length;
    problems.push(
      ...real.map(({ message }) => `${location.file}:${location.line}: ${id} ${message}`),
    );
    if (defects.length === 0)
      problems.push(`${location.file}:${location.line}: ${id} is defective`);
  }
  return { problems, excused };
}

/** Notes that a requirement without code and tests always gets. Other notes point to a mistake in the design. */
const EXPECTED_NOTES = [
  /^test:\S+ does not exist$/,
  /^test:\S+ is not linked to req:\S+$/,
  /^no result for the project \S+$/,
  /^test:\S+ also stands for ".*"; review that it checks both$/,
];

function isExpected({ code, kind, message, notes }: Finding): boolean {
  if (kind !== "defect") return false;
  if (code === "trace.uncovered-need")
    return /: needs (?:impl|test):\S+ which does not exist$/.test(message);
  if (!["scenarios.open", "scenarios.unclear", "edges.missing"].includes(code)) return false;
  return (
    notes.length > 0 && notes.every((note) => EXPECTED_NOTES.some((known) => known.test(note)))
  );
}

function describe({ code, requirement, message, file, line, notes }: Finding): string {
  const place = [file, line].filter(Boolean).join(":");
  const head = [place, code, requirement, message].filter(Boolean).join(" ");
  return [head, ...notes].join("\n    ");
}

function judgeGate(findings: readonly Finding[], waiting: ReadonlySet<string>): Verdict {
  const real = findings.filter(
    (finding) => !(waiting.has(finding.requirement ?? "") && isExpected(finding)),
  );
  return { problems: real.map(describe), excused: findings.length - real.length };
}

const [command = "", ...options] = process.argv.slice(2);
if (command !== "trace" && command !== "gate") throw new Error("Use trace or gate");

// The gate needs the links too, because only they show code of a requirement that is marked as not implemented.
const traced = await runSpecknit(["trace", ...(command === "trace" ? options : [])]);
const trace = traceSchema.parse(traced.json);
const { waiting, wrong } = await findWaiting(trace);
let { failed } = traced;
let verdict = judgeTrace(trace, waiting);
if (command === "gate") {
  const gated = await runSpecknit(["gate", ...options]);
  const { findings, warnings } = gateSchema.parse(gated.json);
  ({ failed } = gated);
  verdict = judgeGate(findings, waiting);
  for (const warning of warnings) console.log(`Warning: ${describe(warning)}`);
}

const problems = [...wrong, ...verdict.problems];
// Specknit failed for a reason that its report does not name.
if (failed && problems.length === 0 && verdict.excused === 0) problems.push("specknit failed");
for (const problem of problems) console.error(`✘ ${problem}`);

const demanded = trace.items.filter(({ origin }) => origin === "spec").length - waiting.size;
const summary = `${command}: ${problems.length === 0 ? "PASS" : "FAIL"}, ${problems.length} problems. ${demanded} requirements are demanded, ${waiting.size} are marked as not implemented yet.`;
console.log(summary);
const summaryFile = process.env["GITHUB_STEP_SUMMARY"];
if (summaryFile !== undefined) await appendFile(summaryFile, `${summary}\n\n`);
process.exitCode = problems.length === 0 ? 0 : 1;

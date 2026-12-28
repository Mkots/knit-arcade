import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { run } from "@knit-arcade/operations/run";

import { startResult } from "./result.ts";

/** As many cases as a release needs. */
const REQUIRED_CASES = 5000;
/** The suites that have properties. */
const SUITES = ["test:unit", "test:integration"] as const;
const root = fileURLToPath(new URL("../../../", import.meta.url));

const { values } = parseArgs({
  options: {
    /** With fewer cases, the result is no evidence for a release. */
    cases: { type: "string", default: String(REQUIRED_CASES) },
    /** Runs one part of the suites, such as `2/5`, because one computer needs too long for all of them. */
    part: { type: "string" },
  },
});
const cases = Number(values.cases);
if (!Number.isInteger(cases) || cases < 1) throw new Error("The number of cases is not valid");
const part = readPart(values.part);

const seed = Math.floor(Math.random() * 2 ** 31);
console.log(`Every property has ${cases} cases. Repeat this run with PROPERTY_SEED=${seed}`);

const finish = await startResult(
  {
    layer: "property",
    size: cases >= REQUIRED_CASES ? "full" : "small",
    seeds: [seed],
    ...(part !== undefined && { part }),
  },
  { directory: `${root}reports/quality`, run, now: () => new Date() },
);
const measures = [
  {
    name: "cases of each property",
    value: cases,
    unit: "cases",
    limit: Math.min(cases, REQUIRED_CASES),
    met: true,
  },
];
// The unit tests take a few minutes, so they are not divided.
for (const suite of SUITES.filter((name) => name !== "test:unit" || (part?.number ?? 1) === 1)) {
  const code = await runSuite(suite);
  measures.push({ name: suite, value: code, unit: "exit code", limit: 0, met: code === 0 });
}
const hasPassed = measures.every(({ met }) => met);
await finish(hasPassed ? "passed" : "failed", measures);
if (!hasPassed) process.exitCode = 1;

function readPart(text: string | undefined) {
  if (text === undefined) return undefined;
  const [, number = 0, of = 0] = (/^(\d+)\/(\d+)$/.exec(text) ?? []).map(Number);
  if (number < 1 || number > of) throw new Error("The part is not valid");
  return { number, of };
}

/** One package after the other, so that the usual limits of time count for the tests that have no more cases than usual. */
async function runSuite(suite: string): Promise<number> {
  const shard = part !== undefined && suite === "test:integration";
  const options = [
    "--continue",
    "--concurrency=1",
    ...(shard ? ["--", `--shard=${part.number}/${part.of}`] : []),
  ];
  const child = spawn("pnpm", ["exec", "turbo", "run", suite, ...options], {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      PROPERTY_CASES: String(cases),
      PROPERTY_SEED: String(seed),
    },
  });
  const [code] = await once(child, "exit");
  // Without a code, a signal has ended it.
  return typeof code === "number" ? code : 1;
}

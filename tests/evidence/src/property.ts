import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { run } from "@knit-arcade/operations";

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
  },
});
const cases = Number(values.cases);
if (!Number.isInteger(cases) || cases < 1) throw new Error("The number of cases is not valid");

const seed = Math.floor(Math.random() * 2 ** 31);
console.log(`Every property has ${cases} cases. Repeat this run with PROPERTY_SEED=${seed}`);

const finish = await startResult(
  { layer: "property", size: cases >= REQUIRED_CASES ? "full" : "small", seeds: [seed] },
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
for (const suite of SUITES) {
  const code = await runSuite(suite);
  measures.push({ name: suite, value: code, unit: "exit code", limit: 0, met: code === 0 });
}
const hasPassed = measures.every(({ met }) => met);
await finish(hasPassed ? "passed" : "failed", measures);
if (!hasPassed) process.exitCode = 1;

/** One package after the other, so that the usual limits of time count for the tests that have no more cases than usual. */
async function runSuite(suite: string): Promise<number> {
  const child = spawn("pnpm", ["exec", "turbo", "run", suite, "--continue", "--concurrency=1"], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, PROPERTY_CASES: String(cases), PROPERTY_SEED: String(seed) },
  });
  const [code] = await once(child, "exit");
  // Without a code, a signal has ended it.
  return typeof code === "number" ? code : 1;
}

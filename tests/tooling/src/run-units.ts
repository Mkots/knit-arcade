/** Runs the units of one runner. Each one is started as the plan says, without a shell and without another filter. */
import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";

import { groupSchema } from "./plan.ts";

const group = groupSchema.parse(JSON.parse(process.env["GROUP"] ?? ""));
const waiting = [...group.units];
if (waiting.length === 0) throw new Error("There is nothing to run");
const failed: string[] = [];

type Unit = (typeof waiting)[number];

// [impl:fast-verification/fr-010#1]
/** Resolves with whether it succeeded. The output of units that run together appears when each one has ended. */
function runUnit({ id, command: [program, ...options] }: Unit): Promise<boolean> {
  return new Promise((resolve) => {
    const output: Buffer[] = [];
    const child = spawn(program, options, {
      stdio: group.together ? ["ignore", "pipe", "pipe"] : ["ignore", "inherit", "inherit"],
    });
    child.stdout?.on("data", (data: Buffer) => output.push(data));
    child.stderr?.on("data", (data: Buffer) => output.push(data));
    const finish = (hasPassed: boolean, reason = ""): void => {
      console.log(`::group::${id}${hasPassed ? "" : " FAILED"}`);
      console.log(`${Buffer.concat(output).toString()}${reason}`);
      console.log("::endgroup::");
      resolve(hasPassed);
    };
    child.on("error", (error) => finish(false, String(error)));
    child.on("close", (code) => finish(code === 0));
  });
}

async function work(): Promise<void> {
  // One that fails stops no other one, because the verdict needs all of them.
  for (let unit = waiting.shift(); unit !== undefined; unit = waiting.shift()) {
    // oxlint-disable-next-line no-await-in-loop -- The others share ports or stores.
    if (!(await runUnit(unit))) failed.push(unit.id);
  }
}

const workers = group.together ? availableParallelism() : 1;
await Promise.all(Array.from({ length: workers }, work));
for (const id of failed) console.log(`::error::${id} failed`);
if (failed.length > 0) process.exitCode = 1;

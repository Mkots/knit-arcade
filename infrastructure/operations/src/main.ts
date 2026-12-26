import { appendFile } from "node:fs/promises";

import { execute, type Context, UsageError } from "./commands.ts";
import { Refusal } from "./refusal.ts";
import { run } from "./run.ts";

const context: Context = {
  run,
  environment: process.env,
  isInGitHub: process.env["GITHUB_ACTIONS"] === "true",
  report(line) {
    console.log(line);
  },
  mask(value) {
    // A command of GitHub Actions. Elsewhere, nothing may print the value.
    if (process.env["GITHUB_ACTIONS"] === "true") console.log(`::add-mask::${value}`);
  },
  async output(name, value) {
    const file = process.env["GITHUB_OUTPUT"];
    if (file) await appendFile(file, `${name}=${value}\n`);
  },
};

try {
  await execute(process.argv.slice(2), context);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = error instanceof UsageError ? 2 : error instanceof Refusal ? 3 : 1;
}

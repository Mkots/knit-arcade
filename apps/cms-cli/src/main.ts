import { homedir } from "node:os";

import { run } from "./run.ts";

process.exitCode = await run(process.argv.slice(2), {
  variables: process.env,
  fetch,
  standardInput: process.stdin,
  isInteractive: process.stdin.isTTY,
  askSecret: async () => "",
  writeOutput: (text) => process.stdout.write(text),
  writeError: (text) => process.stderr.write(text),
  workingDirectory: process.cwd(),
  homeDirectory: homedir(),
  version: process.env["KNIT_CMS_VERSION"] ?? "0.0.0-dev",
});

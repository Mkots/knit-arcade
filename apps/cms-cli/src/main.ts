import { homedir } from "node:os";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

import { run } from "./run.ts";

for (const stream of [process.stdout, process.stderr])
  stream.on("error", (error: NodeJS.ErrnoException) => {
    // The reader, such as `head`, has seen enough. The command still finishes what it does.
    if (error.code !== "EPIPE") throw error;
  });

process.exitCode = await run(process.argv.slice(2), {
  variables: process.env,
  fetch,
  standardInput: process.stdin,
  isInteractive: process.stdin.isTTY,
  askSecret,
  writeOutput: (text) => process.stdout.write(text),
  writeError: (text) => process.stderr.write(text),
  workingDirectory: process.cwd(),
  homeDirectory: homedir(),
  version: process.env["KNIT_CMS_VERSION"] ?? "0.0.0-dev",
});

/** `readline` edits the line, and writes what it would show to nowhere. */
async function askSecret(question: string): Promise<string> {
  const nowhere = new Writable({ write: (_chunk, _encoding, done) => done() });
  const terminal = createInterface({
    input: process.stdin,
    output: nowhere,
    terminal: true,
    historySize: 0,
  });
  process.stderr.write(question);
  return new Promise((resolve) => {
    let answer = "";
    let isInterrupted = false;
    terminal.once("line", (line) => {
      answer = line;
      terminal.close();
    });
    terminal.once("SIGINT", () => {
      isInterrupted = true;
      terminal.close();
    });
    terminal.once("close", () => {
      process.stderr.write("\n");
      // The terminal is as before now, so the process can end like any other one.
      if (isInterrupted) process.kill(process.pid, "SIGINT");
      else resolve(answer);
    });
  });
}

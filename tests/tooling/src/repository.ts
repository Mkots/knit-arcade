import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../../../", import.meta.url));

/** Reads a file by its path from the root of the repository. */
export async function read(path: string): Promise<string> {
  return readFile(new URL(`../../../${path}`, import.meta.url), "utf8");
}

interface ToolResult {
  readonly exitCode: number | string | null | undefined;
  readonly output: string;
}

/** Runs a tool that the root of the repository installs. A failing check is a result, not an error. */
export async function runTool(name: string, args: string[], cwd = root): Promise<ToolResult> {
  return new Promise((resolve) => {
    const options = { cwd, maxBuffer: 64 * 1024 * 1024 };
    execFile(`${root}node_modules/.bin/${name}`, args, options, (error, stdout) => {
      resolve({ exitCode: error === null ? 0 : error.code, output: stdout });
    });
  });
}

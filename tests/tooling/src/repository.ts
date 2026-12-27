import { execFile } from "node:child_process";
import { glob, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { z } from "zod";

export const root = fileURLToPath(new URL("../../../", import.meta.url));

/** Reads a file by its path from the root of the repository. */
export async function read(path: string): Promise<string> {
  return readFile(new URL(`../../../${path}`, import.meta.url), "utf8");
}

interface ToolResult {
  readonly exitCode: number | string | null | undefined;
  readonly output: string;
  readonly errors: string;
}

/** Runs a tool that the root of the repository installs. A failing check is a result, not an error. */
export async function runTool(name: string, args: string[], cwd = root): Promise<ToolResult> {
  return new Promise((resolve) => {
    const options = { cwd, maxBuffer: 64 * 1024 * 1024 };
    execFile(`${root}node_modules/.bin/${name}`, args, options, (error, stdout, stderr) => {
      resolve({ exitCode: error === null ? 0 : error.code, output: stdout, errors: stderr });
    });
  });
}

const manifestSchema = z.object({ scripts: z.record(z.string(), z.string()).default({}) });

interface Package {
  /** The path from the root of the repository. */
  readonly directory: string;
  readonly scripts: Readonly<Record<string, string>>;
}

/** Every package of the workspace, without the root. */
export async function findPackages(): Promise<Package[]> {
  const packages: Package[] = [];
  const places = ["{apps,games,infrastructure,packages,tests}/*", "games/*/server"];
  const files = places.map((place) => `${place}/package.json`);
  for await (const path of glob(files, { cwd: root })) {
    const { scripts } = manifestSchema.parse(JSON.parse(await read(path)));
    packages.push({ directory: dirname(path), scripts });
  }
  return packages;
}

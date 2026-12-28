import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);

/** Starts the file where no other program can be found, so also no Node.js, and refuses one that is not this version. */
export async function checkExecutable(file: string, version: string): Promise<void> {
  const path = resolve(file);
  // Apple silicon only starts signed files. The build merely warns if it could not sign.
  if (process.platform === "darwin") {
    await execute("/usr/bin/codesign", ["--verify", "--strict", path]);
  }
  const start = async (option: string) =>
    (await execute(path, [option], { env: {}, timeout: 60_000 })).stdout;
  const answer = await start("--version");
  if (answer !== `${version}\n`) {
    throw new Error(`${file} has to be ${version}, and says ${JSON.stringify(answer)}`);
  }
  if (!(await start("--help")).startsWith("Usage: knit-cms ")) {
    throw new Error(`${file} does not show its help`);
  }
}

if (import.meta.main) {
  const [file, version, ...others] = process.argv.slice(2);
  if (!file || !version || others.length > 0) {
    throw new Error("Usage: check-executable.ts <file> <version>");
  }
  await checkExecutable(file, version);
  console.log(`${file} works, and is ${version}`);
}

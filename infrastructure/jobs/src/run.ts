import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execute = promisify(execFile);

/** PostgreSQL quotes rows in these parts of an error, and the logs of an operation are public. */
export function removeValues(output: string): string {
  const parts = output.split(/^(?=(?:\S+: )*[A-Z]+:)/m);
  return parts.filter((part) => !/^(?:\S+: )*(?:DETAIL|CONTEXT|STATEMENT):/.test(part)).join("");
}

/** Runs a program and returns its output. Secrets belong into the environment, because arguments appear in errors. */
export async function run(
  program: string,
  options: readonly string[],
  environment: Readonly<Record<string, string>> = {},
): Promise<string> {
  try {
    const { stdout } = await execute(program, options, {
      env: { ...process.env, ...environment },
      maxBuffer: 64 * 1024 ** 2,
    });
    return stdout;
  } catch (error) {
    const output =
      error instanceof Error && "stderr" in error ? removeValues(String(error.stderr)).trim() : "";
    throw new Error(`${program} ${options[0] ?? ""} failed: ${output}`, { cause: error });
  }
}

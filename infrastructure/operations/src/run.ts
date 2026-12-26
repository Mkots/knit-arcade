import { spawn } from "node:child_process";
import { once } from "node:events";
import { text } from "node:stream/consumers";

interface RunOptions {
  readonly input?: string;
  readonly environment?: Readonly<Record<string, string>>;
}

/** Runs a program without a shell, shows its messages, and returns its output. */
export type Run = (
  program: string,
  options: readonly string[],
  settings?: RunOptions,
) => Promise<string>;

export const run: Run = async (program, options, { input = "", environment = {} } = {}) => {
  const child = spawn(program, options, {
    env: { ...process.env, ...environment },
    stdio: ["pipe", "pipe", "inherit"],
  });
  const closed = once(child, "close");
  // A program may end before it has read its input. Its exit code says whether that is a problem.
  child.stdin.on("error", () => {});
  child.stdin.end(input);
  const [output, [code]] = await Promise.all([text(child.stdout), closed]);
  if (code !== 0) throw new Error(`${program} ${options.slice(0, 2).join(" ")} failed`);
  return output.trim();
};

import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

interface CounterServers extends AsyncDisposable {
  readonly process: ChildProcess;
}

/** Runs the client of the counter game together with a real Game Server, for demos or for paid sessions as well. */
export async function startCounterServers(
  program: "in-platform.ts" | "paid.ts",
): Promise<CounterServers> {
  const child = spawn(process.execPath, [fileURLToPath(new URL(program, import.meta.url))], {
    env: { PATH: process.env["PATH"] ?? "" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await once(createInterface(child.stdout), "line", { signal: AbortSignal.timeout(30_000) });
  return {
    process: child,
    [Symbol.asyncDispose]: async () => {
      if (child.exitCode !== null) return;
      const exited = once(child, "exit");
      child.kill();
      await exited;
    },
  };
}

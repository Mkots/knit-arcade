import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const PROGRAMS = {
  /** Only demos. */
  demo: fileURLToPath(new URL("./in-platform.ts", import.meta.url)),
  /** Paid sessions of the platform as well. */
  paid: fileURLToPath(new URL("./paid.ts", import.meta.url)),
};

interface CounterServers extends AsyncDisposable {
  readonly process: ChildProcess;
}

/** Runs the client of the counter game together with a real Game Server. */
export async function startCounterServers(program: keyof typeof PROGRAMS): Promise<CounterServers> {
  const child = spawn(process.execPath, [PROGRAMS[program]], {
    env: { PATH: process.env["PATH"] ?? "" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const stop = async (): Promise<void> => {
    if (child.exitCode !== null) return;
    const exited = once(child, "exit");
    child.kill();
    await exited;
  };
  try {
    await once(createInterface(child.stdout), "line", { signal: AbortSignal.timeout(25_000) });
  } catch (error) {
    // Its ports would be taken for every later test.
    await stop();
    throw error;
  }
  return { process: child, [Symbol.asyncDispose]: stop };
}

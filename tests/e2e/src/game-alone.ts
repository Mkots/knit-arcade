import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";

export const ALONE = "http://127.0.0.1:4110/";

/** Runs the command `demo` of a game for each test of the file. */
export function runAlone(gameId: string): void {
  let demo: ChildProcess;

  test.beforeEach(async () => {
    // The command of the package. Nothing about the platform is known: no address, no key.
    const child = spawn("pnpm", ["--silent", "demo"], {
      cwd: fileURLToPath(new URL(`../../../games/${gameId}/`, import.meta.url)),
      env: { PATH: process.env["PATH"] ?? "", HOME: process.env["HOME"] ?? "" },
      stdio: ["ignore", "pipe", "inherit"],
      detached: true,
    });
    demo = child;
    const [line] = await once(createInterface(child.stdout), "line", {
      signal: AbortSignal.timeout(15_000),
    });
    expect(line).toContain("http://127.0.0.1:4110");
  });

  test.afterEach(async () => {
    const exited = once(demo, "exit");
    // The command starts a process of its own, so the whole group has to end.
    if (demo.pid !== undefined) process.kill(-demo.pid);
    await exited;
  });
}

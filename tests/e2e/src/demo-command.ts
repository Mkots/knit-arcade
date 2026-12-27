import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import { expect } from "@playwright/test";

const HOST = "http://127.0.0.1:4110";
export const DEMO_PAGE = `${HOST}/`;

/** Runs the command `demo` of a game, which knows nothing about the platform: no address, no key. Returns how to stop it. */
export async function startDemoCommand(game: string): Promise<() => Promise<void>> {
  const child = spawn("pnpm", ["--silent", "demo"], {
    cwd: fileURLToPath(new URL(`../../../games/${game}/`, import.meta.url)),
    env: { PATH: process.env["PATH"] ?? "", HOME: process.env["HOME"] ?? "" },
    stdio: ["ignore", "pipe", "inherit"],
    detached: true,
  });
  const exited = once(child, "exit");
  const [line] = await once(createInterface(child.stdout), "line", {
    signal: AbortSignal.timeout(15_000),
  });
  expect(line).toContain(HOST);
  return async () => {
    // The command starts a process of its own, so the whole group has to end.
    if (child.pid !== undefined) process.kill(-child.pid);
    await exited;
  };
}

/** Runs a real Game Server with this game for the page of the platform. */
export async function startDemoServer(game: string): Promise<() => Promise<void>> {
  const file = fileURLToPath(new URL("./demo-game-server.ts", import.meta.url));
  const child = spawn(process.execPath, [file, game], {
    env: { PATH: process.env["PATH"] ?? "" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const exited = once(child, "exit");
  await once(createInterface(child.stdout), "line", { signal: AbortSignal.timeout(15_000) });
  return async () => {
    child.kill();
    await exited;
  };
}

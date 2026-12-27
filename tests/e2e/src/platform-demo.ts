import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import { type Page, test } from "@playwright/test";
import { z } from "zod";

const SERVER = fileURLToPath(new URL("./game-server.ts", import.meta.url));
const messageSchema = z.looseObject({ view: z.unknown().optional() });

/** Runs a real Game Server with the rules of this game for each test of the file. */
export function runGameServer(gameId: string): void {
  let server: ChildProcess;

  test.beforeEach(async () => {
    const child = spawn(process.execPath, [SERVER, gameId], {
      env: { PATH: process.env["PATH"] ?? "" },
      stdio: ["ignore", "pipe", "inherit"],
    });
    server = child;
    await once(createInterface(child.stdout), "line", { signal: AbortSignal.timeout(15_000) });
  });

  test.afterEach(async () => {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  });
}

/** Every view that the Game Server sends from now on, as a curious visitor finds it in the developer tools. */
export function collectViews(page: Page): readonly unknown[] {
  const views: unknown[] = [];
  page.on("websocket", (socket) =>
    socket.on("framereceived", ({ payload }) => {
      const { view } = messageSchema.parse(JSON.parse(payload.toString()));
      if (view !== undefined) views.push(view);
    }),
  );
  return views;
}

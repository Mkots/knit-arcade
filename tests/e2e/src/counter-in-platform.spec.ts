import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";

const SERVERS = fileURLToPath(new URL("./counter/in-platform.ts", import.meta.url));

let servers: ChildProcess;

test.beforeEach(async () => {
  const child = spawn(process.execPath, [SERVERS], {
    env: { PATH: process.env["PATH"] ?? "" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  servers = child;
  await once(createInterface(child.stdout), "line", { signal: AbortSignal.timeout(15_000) });
});

test.afterEach(async () => {
  const exited = once(servers, "exit");
  servers.kill();
  await exited;
});

test("A guest plays the demo of a real game with a real Game Server in the platform", async ({
  page,
}) => {
  await page.goto("/play/counter");
  const game = page.frameLocator('iframe[title="Counter"]');
  const status = page.getByRole("main").locator("output");
  await expect(status).toHaveText("You are playing a demo. Nothing of it is kept.");
  await expect(game.locator("#state")).toHaveText("Count: 0");
  await game.getByRole("button", { name: "Add 10" }).click();
  await expect(game.locator("#state")).toHaveText("Count: 10");
  await game.getByRole("button", { name: "Lose" }).click();
  await expect(page.getByText("This was a demo, so nothing of it is kept.")).toBeVisible();
  await page.getByRole("button", { name: "Play another demo" }).click();
  await expect(game.locator("#state")).toHaveText("Count: 0");
});

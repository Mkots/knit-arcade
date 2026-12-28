import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import { APPLICATION_NAMES } from "@knit-arcade/operations/inventory";
import { expect, test } from "@playwright/test";

const DEMO = fileURLToPath(new URL("@knit-arcade/browser/counter/demo", import.meta.url));
const PAGE = "http://127.0.0.1:4110/";

let demo: ChildProcess;

test.beforeEach(async () => {
  // Nothing about the platform is known: no address, no key.
  const child = spawn(process.execPath, [DEMO], {
    env: { PATH: process.env["PATH"] ?? "" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  demo = child;
  const [line] = await once(createInterface(child.stdout), "line", {
    signal: AbortSignal.timeout(15_000),
  });
  expect(line).toContain("http://127.0.0.1:4110");
});

test.afterEach(async () => {
  const exited = once(demo, "exit");
  demo.kill();
  await exited;
});

// [test:game-server/fr-019#1]
test("A developer starts one game alone and plays it in the browser without a network", async ({
  page,
}) => {
  const hosts = new Set<string>();
  page.on("request", (request) => hosts.add(new URL(request.url()).hostname));
  page.on("websocket", (socket) => hosts.add(new URL(socket.url()).hostname));
  await page.route(
    ({ hostname }) => hostname !== "127.0.0.1",
    (route) => route.abort("internetdisconnected"),
  );

  await page.goto(PAGE);
  const game = page.frameLocator('iframe[title="counter"]');
  const state = page.locator("#state");
  await expect(state).toHaveText("Playing a demo");
  await expect(game.locator("#state")).toHaveText("Count: 0");
  for (let count = 10; count <= 90; count += 10) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one command after the other
    await game.getByRole("button", { name: "Add 10" }).click();
    // oxlint-disable-next-line eslint/no-await-in-loop -- one command after the other
    await expect(game.locator("#state")).toHaveText(`Count: ${count}`);
  }
  await game.getByRole("button", { name: "Add 10" }).click();
  await expect(game.locator("#state")).toHaveText("Over: completed with 100");
  await expect(state).toHaveText("Ended: completed, score 100, performance 1000");

  // Another one, first outside of the game and then inside of it.
  await page.getByRole("button", { name: "Play again" }).click();
  await expect(game.locator("#state")).toHaveText("Count: 0");
  await game.getByRole("button", { name: "Lose" }).click();
  await expect(state).toHaveText("Ended: defeated, score 0, performance 0");
  await game.getByRole("button", { name: "Count again" }).click();
  await expect(state).toHaveText("Playing a demo");
  expect([...hosts]).toEqual(["127.0.0.1"]);

  // No release has it.
  expect(APPLICATION_NAMES).not.toContain("game-demo");
});

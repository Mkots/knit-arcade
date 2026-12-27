import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import { viewSchema } from "@knit-arcade/memory-grid-server/messages";
import { expect, test } from "@playwright/test";
import { z } from "zod";

import { cardOf } from "./host-stand-in.ts";
import { findAllPairs } from "./player.ts";

const SERVER = fileURLToPath(new URL("./game-server.ts", import.meta.url));
const messageSchema = z.looseObject({ view: z.unknown().optional() });

let server: ChildProcess;

test.beforeEach(async () => {
  const child = spawn(process.execPath, [SERVER], {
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

test("A guest plays the demo in the platform with the real Game Server", async ({ page }) => {
  const requests: string[] = [];
  const messages: string[] = [];
  page.on("request", (request) => requests.push(new URL(request.url()).pathname));
  page.on("websocket", (socket) =>
    socket.on("framereceived", ({ payload }) => messages.push(payload.toString())),
  );

  await page.goto("/play/memory-grid");
  const game = page.frameLocator('iframe[title="Memory Grid"]');
  const status = page.getByRole("main").locator("output");
  await expect(status).toHaveText("You are playing a demo. Nothing of it is kept.");
  await expect(cardOf(game, 1)).toHaveAccessibleName("Row 1, column 1: face down");
  await findAllPairs(game, (card) => cardOf(game, card).click());
  await expect(game.getByRole("heading", { name: "All pairs found" })).toBeVisible();
  await expect(page.getByText("This was a demo, so nothing of it is kept.")).toBeVisible();

  await game.getByRole("button", { name: "Play another demo" }).click();
  await expect(game.getByRole("definition").first()).toHaveText("0 of 8");
  await expect(status).toHaveText("You are playing a demo. Nothing of it is kept.");

  // Scripts can have this name too, so only the addresses of the platform count.
  expect(requests.filter((path) => path.startsWith("/api/v1/game-sessions"))).toEqual([]);

  // What a curious guest finds in the developer tools: a motif stands only beside a visible card.
  const views = messages
    .map((message) => messageSchema.parse(JSON.parse(message)).view)
    .filter((view) => view !== undefined);
  expect(views.length).toBeGreaterThan(16);
  for (const view of views) {
    const { cards } = z.object({ cards: z.array(z.record(z.string(), z.unknown())) }).parse(view);
    for (const card of cards) {
      expect(Object.keys(card)).toEqual(
        card["state"] === "closed" ? ["state"] : ["state", "motif"],
      );
    }
    // And nothing else than the fields that the game knows.
    expect(viewSchema.strict().parse(view)).toEqual(view);
  }
});

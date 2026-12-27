import { expect, it } from "vitest";
import { WebSocket } from "ws";
import { z } from "zod";

import { startGameServerProcess } from "./game-server-process.ts";
import { PLATFORM_ORIGIN } from "./play-client.ts";

// [test:game-server/fr-002#1]
it("keeps the score when a changed client claims another one, and shows it neither seed nor state", async () => {
  await using server = await startGameServerProcess();
  const page = await server.openPaid();
  const welcome = await page.waitFor("welcome");
  // What the module releases, and not its random numbers or its performance.
  expect(Object.keys(z.record(z.string(), z.unknown()).parse(welcome.view)).toSorted()).toEqual([
    "count",
    "luck",
    "phase",
    "steps",
  ]);

  page.command(1, { kind: "add", amount: 10 });
  page.command(2, { kind: "claim", count: 100, score: 100 });
  page.command(3, { kind: "add", amount: 5, count: 100, performance: 1000 });
  await page.waitFor("rejected", ({ seq, reason }) => seq === 2 && reason === "invalid_command");
  await page.waitFor("ack", ({ seq }) => seq === 3);
  page.send({ type: "exit", score: 100, performance: 1000 });
  expect(await page.waitFor("ended")).toEqual({
    type: "ended",
    outcome: "abandoned",
    score: 15,
    performance: 150,
  });
  await expect
    .poll(() => server.platform.ofKind("result"))
    .toMatchObject([{ body: { score: 15, performance: 150, continuesApplied: 0 } }]);
  for (const text of page.texts) expect(text).not.toMatch(/seed|random|counter|[\da-f]{32}/i);
});

it("refuses a page of a foreign origin and an unknown path before a connection exists", async () => {
  await using server = await startGameServerProcess();
  const refuse = (path: string, origin?: string): Promise<string> =>
    new Promise((resolve, reject) => {
      const socket = new WebSocket(`ws://127.0.0.1:${server.port}${path}`, {
        ...(origin !== undefined && { origin }),
      });
      socket.on("error", ({ message }) => resolve(message));
      socket.on("open", () => reject(new Error("The connection is open")));
    });
  expect(await refuse("/v1/play", "https://foreign.example")).toContain("403");
  expect(await refuse("/v1/play")).toContain("403");
  expect(await refuse("/v2/play", PLATFORM_ORIGIN)).toContain("404");
});

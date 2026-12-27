import { randomUUID } from "node:crypto";

import { expect, it } from "vitest";

import { startGameServerProcess } from "./game-server-process.ts";

const RETURNS = 10;

// [test:game-server/sc-003#1]
it("shows a player who returns the full state within 1 second while 150 sessions run", async () => {
  await using server = await startGameServerProcess();
  const sessions = Array.from({ length: 150 }, () => randomUUID());
  const pages = await Promise.all(sessions.map((sid) => server.openPaid(sid)));
  await Promise.all(pages.map((page) => page.waitFor("welcome")));
  const refused = await server.openPaid();
  expect(await refused.closed).toEqual({ reason: "server_full", code: 4429 });

  for (const [index, sid] of sessions.slice(0, RETURNS).entries()) {
    const page = pages[index];
    page?.command(1, { kind: "add", amount: 9 });
    await page?.waitFor("ack");
    page?.cut();
    const startedAt = performance.now();
    const next = await server.openPaid(sid, "resume");
    expect(await next.waitFor("welcome")).toMatchObject({ resumed: true, view: { count: 9 } });
    expect(performance.now() - startedAt).toBeLessThan(1000);
  }
  // Every other session still runs.
  expect(server.platform.ofKind("failure")).toEqual([]);
});

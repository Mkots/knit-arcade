import { randomUUID } from "node:crypto";

import { expect, it } from "vitest";
import { z } from "zod";

import { startGameServerProcess } from "./game-server-process.ts";

const readView = (view: unknown) =>
  z.object({ count: z.int(), steps: z.int(), luck: z.int() }).parse(view);

// [test:game-server/fr-012#1]
it("gives a player who returns after a lost connection the same state, and goes on", async () => {
  await using server = await startGameServerProcess();
  const sid = randomUUID();
  const page = await server.openPaid(sid);
  page.command(1, { kind: "add", amount: 9 });
  const before = await page.waitFor("state", ({ ack }) => ack === 1);
  page.cut();
  // Only the lease says that the server has noticed it.
  await expect
    .poll(() => server.platform.ofKind("lease").at(-1)?.body.phase, { timeout: 25_000 })
    .toBe("paused");

  const next = await server.openPaid(sid, "resume");
  const welcome = await next.waitFor("welcome");
  expect(welcome).toMatchObject({ resumed: true, ack: 1, phase: "running" });
  expect(readView(welcome.view)).toMatchObject({ count: 9, luck: readView(before.view).luck });
  // Game time goes on where it stood.
  const { steps } = readView(welcome.view);
  const following = await next.waitFor("state", ({ serverSeq }) => serverSeq > welcome.serverSeq);
  expect(readView(following.view).steps).toBeLessThanOrEqual(steps + 5);
  expect(readView(following.view).steps).toBeGreaterThan(steps);

  // After the end, a return shows the result.
  next.send({ type: "exit" });
  await next.closed;
  const last = await server.openPaid(sid, "resume");
  expect(await last.closed).toEqual({ reason: "ended", code: 1000 });
  expect(last.received).toMatchObject([
    { type: "ended", outcome: "abandoned", score: 9 },
    { type: "bye", reason: "ended" },
  ]);
});

// [test:game-server/fr-012-replaced#1]
it("tells the first tab that a second one has taken its session", async () => {
  await using server = await startGameServerProcess();
  const sid = randomUUID();
  const first = await server.openPaid(sid);
  first.command(1, { kind: "add", amount: 9 });
  await first.waitFor("ack");
  const second = await server.openPaid(sid, "resume");
  expect(await first.closed).toEqual({ reason: "replaced", code: 1000 });
  const welcome = await second.waitFor("welcome");
  expect(welcome).toMatchObject({ ack: 1, view: { count: 9 } });
  second.command(2, { kind: "add", amount: 1 });
  expect(await second.waitFor("state", ({ ack }) => ack === 2)).toMatchObject({
    view: { count: 10 },
  });
});

// [test:game-server/fr-012-restart#1]
it("does not know a session any more after a restart, and creates no game for it", async () => {
  await using server = await startGameServerProcess();
  const sid = randomUUID();
  const page = await server.openPaid(sid);
  await page.waitFor("welcome");
  await using restarted = await server.restart();
  const starts = restarted.platform.ofKind("start").length;
  const next = await restarted.openPaid(sid, "resume");
  expect(await next.closed).toEqual({ reason: "unknown_session", code: 4404 });
  expect(next.received).toHaveLength(1);
  expect(restarted.platform.ofKind("start")).toHaveLength(starts);
});

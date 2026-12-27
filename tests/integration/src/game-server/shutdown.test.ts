import { randomUUID } from "node:crypto";

import { expect, it } from "vitest";

import { startGameServerProcess } from "./game-server-process.ts";
import { connectPage } from "./play-client.ts";

type Server = Awaited<ReturnType<typeof startGameServerProcess>>;

/** Asks the server to stop. Resolves with the exit code and the seconds that it took. */
async function stop(server: Server) {
  const startedAt = performance.now();
  server.process.kill("SIGTERM");
  const code = await server.exited;
  return { code, seconds: (performance.now() - startedAt) / 1000 };
}

// [test:game-server/fr-018#1]
it("reports every open paid session, tells the players and exits", async () => {
  await using server = await startGameServerProcess();
  const sessions = [randomUUID(), randomUUID(), randomUUID()];
  const [running, lost, ended, demo] = await Promise.all([
    server.openPaid(sessions[0]),
    server.openPaid(sessions[1]),
    server.openPaid(sessions[2]),
    server.openDemo(),
  ]);
  await Promise.all([running, lost, ended, demo].map((page) => page.waitFor("welcome")));
  lost.cut();
  ended.send({ type: "exit" });
  await ended.closed;

  const { code, seconds } = await stop(server);
  expect(code).toBe(0);
  expect(seconds).toBeLessThan(10);
  expect(await running.closed).toEqual({ reason: "shutdown", code: 1001 });
  expect(await demo.closed).toEqual({ reason: "shutdown", code: 1001 });
  const failures = server.platform.ofKind("failure");
  expect(failures.map(({ id }) => id).toSorted()).toEqual(sessions.slice(0, 2).toSorted());
  expect(new Set(failures.map(({ body }) => body.reason))).toEqual(new Set(["server_shutdown"]));
  expect(server.platform.ofKind("result").map(({ id }) => id)).toEqual(sessions.slice(2));
});

// [test:game-server/fr-018-silent#1]
it("exits within 10 seconds if the platform does not answer, and refuses new connections at once", async () => {
  await using server = await startGameServerProcess();
  const pages = await Promise.all([server.openPaid(), server.openPaid()]);
  await Promise.all(pages.map((page) => page.waitFor("welcome")));
  server.platform.fallSilent();
  const [ending] = pages;
  ending.send({ type: "exit" });
  await ending.closed;

  const stopped = stop(server);
  await expect.poll(() => server.logs.at(-1)?.msg).toBe("ending sessions");
  await expect(connectPage(server.port)).rejects.toThrow("ECONNREFUSED");
  const { code, seconds } = await stopped;
  expect(code).toBe(0);
  expect(seconds).toBeLessThan(10);
  expect(await pages[1].closed).toEqual({ reason: "shutdown", code: 1001 });
  // The result was tried once more, and nothing was given up before.
  expect(server.platform.ofKind("result").length).toBeGreaterThanOrEqual(2);
  expect(server.platform.ofKind("failure").length).toBeGreaterThanOrEqual(1);
});

// [test:game-server/sc-004#1]
it("reports 120 open paid sessions during a shutdown of at most 10 seconds", async () => {
  await using server = await startGameServerProcess();
  const sessions = Array.from({ length: 120 }, () => randomUUID());
  const pages = await Promise.all(sessions.map((sid) => server.openPaid(sid)));
  await Promise.all(pages.map((page) => page.waitFor("welcome")));
  const { code, seconds } = await stop(server);
  expect(code).toBe(0);
  expect(seconds).toBeLessThan(10);
  const reported = server.platform.ofKind("failure").map(({ id }) => id);
  expect(reported.toSorted()).toEqual(sessions.toSorted());
});

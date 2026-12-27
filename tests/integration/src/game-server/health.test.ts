import { expect, it } from "vitest";

import { startGameServerProcess } from "./game-server-process.ts";

const askHealth = async (port: number, path: "live" | "ready") => {
  const response = await fetch(`http://127.0.0.1:${port}/health/${path}`);
  return { status: response.status, body: await response.json() };
};

// [test:game-server/fr-020#1]
it("is ready while the platform is down, and logs its numbers without a ticket", async () => {
  await using server = await startGameServerProcess();
  server.platform.fallSilent();
  expect(await askHealth(server.port, "live")).toEqual({ status: 200, body: { status: "alive" } });
  expect(await askHealth(server.port, "ready")).toEqual({ status: 200, body: { status: "ready" } });

  // A demo plays, a paid session waits for the platform, and a page is too old.
  const demo = await server.openDemo();
  await demo.waitFor("welcome");
  demo.command(1, { kind: "add", amount: 7, secret: "from-the-command" });
  await demo.waitFor("state");
  const paid = await server.openPaid();
  const old = await server.connect();
  old.hello({ mode: "demo", clientVersion: "9.0.0" });
  expect((await old.closed).reason).toBe("version_mismatch");
  expect((await paid.closed).reason).toBe("unavailable");

  // One game that fails does not make the server unready.
  const broken = await server.openDemo("other-counter");
  await broken.waitFor("welcome");
  broken.command(1, { kind: "crash" });
  await broken.closed;
  expect((await askHealth(server.port, "ready")).status).toBe(200);

  const readNumbers = () => server.logs.filter(({ msg }) => msg === "game numbers");
  await expect.poll(readNumbers, { timeout: 70_000, interval: 500 }).toHaveLength(2);
  const [counter, other] = readNumbers();
  expect(counter).toMatchObject({
    gameId: "counter",
    // The start of the paid session can still be repeated.
    sessions: { demo: 1, paid: 1 },
    refusals: { version_mismatch: 1, unavailable: 1 },
    failures: 0,
    moduleStarts: 1,
    waitingReports: 0,
    commandToStateP95Ms: expect.any(Number),
  });
  expect(other).toMatchObject({
    gameId: "other-counter",
    sessions: { demo: 0, paid: 0 },
    failures: 1,
    moduleStarts: 2,
    commandToStateP95Ms: null,
  });

  // The credential and the ticket of the paid session.
  expect(server.secrets()).toHaveLength(2);
  const log = JSON.stringify(server.logs);
  for (const secret of [...server.secrets(), "from-the-command", "seed"]) {
    expect(log).not.toContain(secret);
  }
}, 90_000);

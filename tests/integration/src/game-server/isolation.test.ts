import { randomUUID } from "node:crypto";

import type { ServerMessage } from "@knit-arcade/play-protocol";
import { expect, it } from "vitest";

import { startGameServerProcess } from "./game-server-process.ts";
import type { PlayClient } from "./play-client.ts";

type Server = Awaited<ReturnType<typeof startGameServerProcess>>;

/** A paid session of each game. */
async function openBoth(server: Server) {
  const [sid, otherSid] = [randomUUID(), randomUUID()];
  const [broken, other] = await Promise.all([
    server.openPaid(sid),
    server.openPaid(otherSid, "start", "other-counter"),
  ]);
  await Promise.all([broken.waitFor("welcome"), other.waitFor("welcome")]);
  return { sid, broken, other };
}

const countStates = ({ received }: PlayClient): number =>
  received.filter(({ type }: ServerMessage) => type === "state").length;

/** Waits until the game can be played again. */
async function waitForReturn(server: Server): Promise<void> {
  await expect
    .poll(
      async () => {
        const page = await server.openDemo();
        await Promise.race([page.closed, page.waitFor("welcome")]);
        page.cut();
        return page.received[0]?.type;
      },
      { timeout: 30_000, interval: 250 },
    )
    .toBe("welcome");
}

/** Lets one game fail with this command, and returns what everybody saw who played it or the other one. */
async function failOneGame(server: Server, kind: string) {
  const { sid, broken, other } = await openBoth(server);
  const demo = await server.openDemo();
  await demo.waitFor("welcome");
  broken.command(1, { kind });
  const [paidEnd, demoEnd] = await Promise.all([broken.closed, demo.closed]);

  other.command(1, { kind: "add", amount: 9 });
  await other.waitFor("state", ({ ack }) => ack === 1);
  const refused = await (await server.openDemo()).closed;
  await waitForReturn(server);
  other.command(2, { kind: "win" });
  const { outcome, score } = await other.waitFor("ended");
  const failures = server.platform.ofKind("failure").map(({ id, body }) => ({
    isBrokenSession: id === sid,
    reason: body.reason,
  }));
  return { ends: [paidEnd.reason, demoEnd.reason], refused, failures, other: { outcome, score } };
}

/** The players of the game are told, only the paid session is reported, and the other game goes on. */
const failsWith = (reason: string) => ({
  ends: ["failed", "failed"],
  refused: { reason: "game_unavailable", code: 4503 },
  failures: [{ isBrokenSession: true, reason }],
  other: { outcome: "completed", score: 9 },
});

// [test:game-server/fr-017#1]
it("reports only the sessions of a module that stops as failed", async () => {
  await using server = await startGameServerProcess();
  expect(await failOneGame(server, "crash")).toEqual(failsWith("module_crash"));
});

// [test:game-server/fr-017-hang#1]
it("ends a module in an endless loop, and offers its game again", async () => {
  await using server = await startGameServerProcess();
  expect(await failOneGame(server, "hang")).toEqual(failsWith("module_unresponsive"));
});

// [test:game-server/fr-017-memory#1]
it("ends a module that allocates memory without an end", async () => {
  await using server = await startGameServerProcess();
  expect(await failOneGame(server, "allocate")).toEqual(failsWith("module_crash"));
});

// [test:game-server/fr-017-result#1]
it.each(["overrate", "throw"])(
  "fails only the session whose module answers with `%s`, and not another one of the same game",
  async (kind) => {
    await using server = await startGameServerProcess();
    const sid = randomUUID();
    const [broken, neighbour] = await Promise.all([server.openPaid(sid), server.openPaid()]);
    await Promise.all([broken.waitFor("welcome"), neighbour.waitFor("welcome")]);
    broken.command(1, { kind });
    expect(await broken.closed).toEqual({ reason: "failed", code: 4500 });
    await expect
      .poll(() => server.platform.ofKind("failure"))
      .toMatchObject([{ id: sid, body: { reason: "module_crash" } }]);
    neighbour.command(1, { kind: "win" });
    expect(await neighbour.waitFor("ended")).toMatchObject({ outcome: "completed" });
    await expect.poll(() => server.platform.ofKind("result")).toHaveLength(1);
    expect(server.platform.ofKind("failure")).toHaveLength(1);
  },
);

// [test:game-server/sc-002#1]
it("never lets another game wait longer than 1 second while one fails in three ways", async () => {
  await using server = await startGameServerProcess();
  const others = await Promise.all(
    Array.from({ length: 5 }, () => server.openPaid(randomUUID(), "start", "other-counter")),
  );
  await Promise.all(others.map((page) => page.waitFor("welcome")));

  const over = new AbortController();
  /** Asks each other session again and again, and measures how long its state takes. */
  const measurements = others.map(async (page) => {
    let longest = 0;
    for (let seq = 1; !over.signal.aborted; seq += 1) {
      const startedAt = performance.now();
      // The last one is refused by the rules, which is an answer as well.
      page.command(seq, { kind: "add", amount: 1 });
      await Promise.race([
        page.waitFor("ack", (message) => message.seq === seq),
        page.waitFor("rejected", (message) => message.seq === seq),
      ]);
      longest = Math.max(longest, performance.now() - startedAt);
      const states = countStates(page);
      const waitedFrom = performance.now();
      await expect.poll(() => countStates(page), { timeout: 5000 }).toBeGreaterThan(states);
      longest = Math.max(longest, performance.now() - waitedFrom);
    }
    return longest;
  });

  for (const kind of ["crash", "hang", "allocate"]) {
    await waitForReturn(server);
    const broken = await server.openPaid();
    await broken.waitFor("welcome");
    broken.command(1, { kind });
    expect(await broken.closed).toMatchObject({ reason: "failed" });
  }
  over.abort();
  for (const longest of await Promise.all(measurements)) expect(longest).toBeLessThan(1000);
  expect(others.flatMap(({ received }) => received.filter(({ type }) => type === "bye"))).toEqual(
    [],
  );
});

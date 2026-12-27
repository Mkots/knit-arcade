import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";

import { pass, SILENCE, startPlayStandIn } from "./stand-ins.ts";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const MINUTE_MS = 60_000;

function readNumbers(lines: readonly string[]) {
  const schema = z.looseObject({ msg: z.literal("game numbers") });
  return lines.flatMap((line) => schema.safeParse(JSON.parse(line)).data ?? []);
}

it("writes what happened to a game in each minute, and begins again", async () => {
  const { openPage, openPaid, lines, sign } = startPlayStandIn();
  const demo = openPage();
  demo.hello();
  const paid = openPaid();
  await pass();
  paid.command(1, { kind: "add", amount: 1 });
  openPage().hello({ mode: "demo", clientVersion: "9.0.0" });
  openPage().hello({ mode: "demo", clientVersion: "9.0.0" });
  openPage().hello({ mode: "paid", ticket: `${sign()}x` });
  // Whoever invents names of games does not fill the log.
  openPage().hello({ mode: "demo", gameId: "invented" });
  const keepAlive = setInterval(() => {
    demo.send({ type: "ping" });
    paid.send({ type: "ping" });
  }, 5000);
  await pass(MINUTE_MS);

  const quiet = {
    gameId: "tally",
    sessions: { paid: 1, demo: 1 },
    waitingReports: 0,
    refusals: {},
    failures: 0,
    moduleStarts: 0,
    commandToStateP95Ms: null,
  };
  const busy = {
    ...quiet,
    moduleStarts: 1,
    refusals: { version_mismatch: 2, ticket_invalid: 1 },
    commandToStateP95Ms: 1,
  };
  expect(readNumbers(lines)).toMatchObject([busy]);
  await pass(MINUTE_MS);
  expect(readNumbers(lines)).toMatchObject([busy, quiet]);
  expect(readNumbers(lines)[1]?.["refusals"]).toEqual({});
  clearInterval(keepAlive);
});

it("counts sessions that failed, and their reports that wait", async () => {
  const { openPaid, platform, lines } = startPlayStandIn();
  const page = openPaid();
  await pass();
  platform.answer = ({ kind }) => (kind === "failure" ? SILENCE : undefined);
  page.command(1, { kind: "throw" });
  await pass(MINUTE_MS);
  expect(readNumbers(lines)).toMatchObject([
    { sessions: { paid: 0, demo: 0 }, failures: 1, waitingReports: 1 },
  ]);
});

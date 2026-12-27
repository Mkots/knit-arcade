import { createGameSessions } from "@knit-arcade/api/game-sessions";
import { pino } from "pino";
import { afterAll, beforeAll, expect, it } from "vitest";

import { SECOND, startSessions, type TestSessions } from "./fixture.ts";

let platform: TestSessions;
beforeAll(async () => {
  platform = await startSessions();
});
afterAll(() => platform[Symbol.asyncDispose]());

/** The part of the line that a reader of the log looks for. */
const numbers = (charged: number, active: number, refunds: object) =>
  `"open":${JSON.stringify({ charged, active, awaiting_continue: 0 })},"refunds":${JSON.stringify(refunds)},"msg":"session numbers"`;

it("The log has the open sessions, the refunds since the last numbers, and an alarm for a forgotten session", async () => {
  const lines: string[] = [];
  const logger = pino({ level: "info" }, { write: (line: string) => void lines.push(line) });
  const observed = createGameSessions({ ...platform.options, logger });
  /** The numbers are written as soon as the work begins. */
  const readNumbers = async (): Promise<string> => {
    lines.length = 0;
    observed.start();
    await observed.stop();
    return lines.join("");
  };
  const { player, id } = await platform.startCharged();
  await platform.startPlaying();
  expect(await readNumbers()).toContain(numbers(1, 1, {}));

  platform.clock.moveBy(SECOND);
  await platform.cancel(player, id);
  expect(await readNumbers()).toContain(numbers(0, 1, { player_cancelled: 1 }));
  platform.clock.moveBy(SECOND);
  expect(await readNumbers()).toContain(numbers(0, 1, {}));

  // Nobody looked for a long time, so the session is still open.
  platform.clock.moveBy(931 * SECOND);
  expect(await readNumbers()).toContain("a session is open for too long");
  const again = await readNumbers();
  expect(again).not.toContain("a session is open for too long");
  expect(again).not.toContain(player);
});

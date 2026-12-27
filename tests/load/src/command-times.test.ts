import type { ServerMessage } from "@knit-arcade/play-protocol";
import { expect, it } from "vitest";

import { ANSWER_TIMEOUT_MS, createCommandTimes } from "./command-times.ts";

const state = (ack: number): ServerMessage => ({ type: "state", serverSeq: 1, ack, view: {} });

/** Commands 1 to 3, planned at 100, 200 and 300. */
function sendThree() {
  const times = createCommandTimes();
  for (const seq of [1, 2, 3]) times.sent(seq, seq * 100);
  return times;
}

it.each<[string, ServerMessage]>([
  ["ack", { type: "ack", seq: 2 }],
  ["state", state(2)],
  ["resync", { type: "resync", serverSeq: 1, ack: 2, view: {} }],
])("A command is answered by the first %s with its number or a later one", (_, message) => {
  const times = sendThree();
  expect(times.receive(message, 350)).toEqual([
    { measure: "command", at: 100, ms: 250, outcome: "answered" },
    { measure: "command", at: 200, ms: 150, outcome: "answered" },
  ]);
  expect(times.receive(message, 360)).toEqual([]);
  expect(times.receive(state(3), 360).map(({ ms }) => ms)).toEqual([60]);
});

it("A rejected command is refused with its reason, and the others wait on", () => {
  const times = sendThree();
  const rejected = times.receive({ type: "rejected", seq: 2, reason: "card_open" }, 250);
  expect(rejected).toEqual([
    { measure: "command", at: 200, ms: 50, outcome: "refused", code: "card_open" },
  ]);
  expect(times.receive(state(3), 400).map(({ at }) => at)).toEqual([100, 300]);
});

it("A command without an answer fails after its time, once", () => {
  const times = sendThree();
  expect(times.expire(ANSWER_TIMEOUT_MS + 99)).toEqual([]);
  expect(times.expire(ANSWER_TIMEOUT_MS + 200).map(({ at, code }) => [at, code])).toEqual([
    [100, "timeout"],
    [200, "timeout"],
  ]);
  expect(times.breakOff(400).map(({ at, code }) => [at, code])).toEqual([[300, "connection_lost"]]);
  expect(times.breakOff(400)).toEqual([]);
});

it("Commands that the end of the game overtook do not count", () => {
  const times = sendThree();
  times.receive({ type: "ended", outcome: "completed", score: 1, performance: 1 }, 310);
  expect(times.breakOff(400)).toEqual([]);
});

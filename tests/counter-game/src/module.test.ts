import { describeGameModule } from "@knit-arcade/game-module/testing";
import * as fc from "fast-check";
import { expect, it } from "vitest";

import type { CounterCommand } from "./messages.ts";
import counterGame from "./module.ts";

describeGameModule(counterGame, {
  play: ({ count }): CounterCommand => ({ kind: "add", amount: Math.min(7, 100 - count) }),
  // The other commands break the module on purpose.
  commands: fc.oneof(
    fc.integer({ min: 1, max: 10 }).map((amount): CounterCommand => ({ kind: "add", amount })),
    fc.constantFrom<CounterCommand>({ kind: "lose" }, { kind: "win" }),
  ),
});

it("only fails in the ways that a test asks for", () => {
  const state = counterGame.create({ seed: "0123456789abcdef0123456789abcdef" });
  const time = { elapsedMs: 0 };
  expect(() => counterGame.onCommand(state, { kind: "throw" }, time)).toThrow("broken");
  const answer = counterGame.onCommand(state, { kind: "overrate" }, time);
  expect("state" in answer && counterGame.result(answer.state).performance).toBe(1001);
});

import { expect, test } from "vitest";

import { type ClientEvent, type ClientState, follow } from "./client-state.ts";
import { ended, offered, playing, stateEvent, viewWith } from "./known-views.ts";
import { findSound } from "./sounds.ts";

const hear = (state: ClientState, event: ClientEvent) => findSound(state, follow(state, event));

test("Each turn, the last ten seconds and each end have a sound", () => {
  const turn = (kind: "opened" | "pair" | "mismatch", mismatches = 0) =>
    hear(
      playing(),
      stateEvent(viewWith({ mismatches, lastTurn: { number: 1, kind, cards: [1] } })),
    );
  expect([turn("opened"), turn("pair"), turn("mismatch", 1)]).toEqual([
    "opened",
    "pair",
    "mismatch",
  ]);
  // The end follows, with its own sound.
  expect(turn("mismatch", 10)).toBeUndefined();

  const at = (from: number, to: number) =>
    hear(
      playing(viewWith({ remainingSeconds: from })),
      stateEvent(viewWith({ remainingSeconds: to })),
    );
  expect([at(12, 11), at(11, 10), at(10, 9)]).toEqual([undefined, "last-seconds", undefined]);
  expect(hear(playing(), ended("completed", 1000))).toBe("completed");
  expect(hear(playing(), ended("defeated", 0))).toBe("lost");
  expect(hear(playing(viewWith(), "paid"), offered)).toBe("lost");
});

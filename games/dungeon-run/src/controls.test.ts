import type { Command } from "@knit-arcade/dungeon-run-server/messages";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { type Controls, createControls } from "./controls.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

interface Session {
  readonly controls: Controls;
  readonly sent: readonly Command[];
  isPlaying: boolean;
  accept: () => Promise<void>;
}

function start(): Session {
  const sent: Command[] = [];
  const session: Session = {
    sent,
    isPlaying: true,
    accept: () => Promise.resolve(),
    controls: createControls({
      send: (command) => ({ seq: sent.push(command), accepted: session.accept() }),
      canPlay: () => session.isPlaying,
      now: () => Date.now(),
      wait: (run, milliseconds) => void setTimeout(run, milliseconds),
    }),
  };
  return session;
}

const RIGHT: Command = { kind: "move", direction: "right" };

// The tag of the test FR-013 held belongs here.
it("sends one step in a second for a held key, if each answer takes a second", async () => {
  const { controls, sent } = start();
  expect(controls.keyDown("ArrowRight")).toBe(true);
  // The browser repeats the key.
  const repeating = setInterval(() => controls.keyDown("ArrowRight"), 100);
  await vi.advanceTimersByTimeAsync(1000);
  clearInterval(repeating);
  expect(sent).toEqual([RIGHT]);
  controls.handled(1, true);
  expect(sent).toEqual([RIGHT, RIGHT]);
  controls.keyUp("ArrowRight");
  await vi.advanceTimersByTimeAsync(1000);
  controls.handled(2, true);
  await vi.advanceTimersByTimeAsync(1000);
  expect(sent).toHaveLength(2);
});

it("walks with a held key at a pace that can be stopped, and takes a new press at once", async () => {
  const { controls, sent } = start();
  controls.keyDown("d");
  controls.handled(1, true);
  expect(sent).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(179);
  expect(sent).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(sent).toHaveLength(2);
  controls.keyUp("d");
  controls.handled(2, true);
  controls.keyDown("w");
  expect(sent.at(-1)).toEqual({ kind: "move", direction: "up" });
  expect(sent).toHaveLength(3);
});

it("drops input until the answer, whatever it comes from", () => {
  const { controls, sent } = start();
  controls.choose(RIGHT);
  controls.choose({ kind: "wait" });
  controls.keyDown(" ");
  controls.handled(0, true);
  expect(sent).toEqual([RIGHT]);
  controls.keyUp(" ");
  controls.handled(1, true);
  controls.keyDown(" ");
  expect(sent).toEqual([RIGHT, { kind: "wait" }]);
});

it("does not walk against a wall again until the key is pressed again", async () => {
  const { controls, sent } = start();
  controls.keyDown("ArrowRight");
  controls.handled(1, false);
  await vi.advanceTimersByTimeAsync(1000);
  expect(sent).toHaveLength(1);
  controls.keyUp("ArrowRight");
  controls.keyDown("ArrowRight");
  expect(sent).toHaveLength(2);
});

it("takes the next input after a command that the page refused, and after a pause", async () => {
  const session = start();
  const { controls, sent } = session;
  session.accept = () => Promise.reject(new Error("rate_limited"));
  controls.choose(RIGHT);
  await vi.advanceTimersByTimeAsync(0);
  session.accept = () => Promise.resolve();
  controls.choose(RIGHT);
  expect(sent).toHaveLength(2);
  controls.reset();
  controls.choose(RIGHT);
  expect(sent).toHaveLength(3);
});

it("sends nothing while the run is not being played, and leaves other keys to the browser", () => {
  const session = start();
  session.isPlaying = false;
  session.controls.keyDown("ArrowUp");
  session.controls.choose(RIGHT);
  expect(session.sent).toEqual([]);
  expect(session.controls.keyDown("Tab")).toBe(false);
});

import type { MeteorCommand } from "@knit-arcade/meteor-rush-server/messages";
import { expect, it } from "vitest";

import { createControls, type Timer } from "./controls.ts";

/** A timer that only moves when it is told. */
function createTimer(): Timer & { readonly pass: (milliseconds: number) => void } {
  let time = 1000;
  let waiting: { readonly at: number; readonly run: () => void }[] = [];
  return {
    now: () => time,
    after: (milliseconds, run) => {
      waiting.push({ at: time + milliseconds, run });
    },
    pass: (milliseconds) => {
      const end = time + milliseconds;
      for (; time < end; time += 1) {
        const due = waiting.filter(({ at }) => at <= time);
        waiting = waiting.filter(({ at }) => at > time);
        for (const { run } of due) run();
      }
    },
  };
}

function start() {
  const sent: MeteorCommand[] = [];
  const timer = createTimer();
  let isSteerable = true;
  const controls = createControls({
    send: (command) => sent.push(command),
    timer,
    isSteerable: () => isSteerable,
  });
  return {
    controls,
    timer,
    /** What was sent since the last question. */
    take: () => {
      timer.pass(200);
      return sent.splice(0);
    },
    allow: (value: boolean) => {
      isSteerable = value;
    },
  };
}

const LEFT: MeteorCommand = { kind: "target", x: 0 };
const RIGHT: MeteorCommand = { kind: "target", x: 360 };
const STOP: MeteorCommand = { kind: "stop" };

it("steers while a key is held, and stops after its release", () => {
  const { controls, take } = start();
  for (const [code, command] of [
    ["ArrowLeft", LEFT],
    ["KeyA", LEFT],
    ["ArrowRight", RIGHT],
    ["KeyD", RIGHT],
  ] as const) {
    expect(controls.press(code)).toBe(true);
    // The system repeats the event of a held key.
    controls.press(code);
    expect(take()).toEqual([command]);
    controls.release(code);
    expect(take()).toEqual([STOP]);
  }
  expect(controls.press("Tab")).toBe(false);
  controls.release("Tab");
  expect(take()).toEqual([]);
});

// [test:meteor-rush/fr-012-both-keys#1]
it("follows the left key while the right one is held, and the right one again afterwards", () => {
  const { controls, take } = start();
  controls.press("ArrowRight");
  expect(take()).toEqual([RIGHT]);
  controls.press("ArrowLeft");
  expect(take()).toEqual([LEFT]);
  controls.release("ArrowLeft");
  expect(take()).toEqual([RIGHT]);
  controls.release("ArrowRight");
  expect(take()).toEqual([STOP]);
});

// [test:meteor-rush/fr-012-focus#1]
it("stops when the window loses the focus while a key is held", () => {
  const { controls, take } = start();
  controls.press("ArrowLeft");
  expect(take()).toEqual([LEFT]);
  controls.loseFocus();
  expect(take()).toEqual([STOP]);
  // Its release comes much later, or never.
  controls.release("ArrowLeft");
  expect(take()).toEqual([]);
  controls.loseFocus();
  expect(take()).toEqual([]);
});

it("sends the place of a pointer at most every 100 milliseconds, and always the last one", () => {
  const { controls, timer, take } = start();
  for (let x = 0; x < 50; x += 1) {
    controls.point(x);
    timer.pass(10);
  }
  const sent = take();
  expect(sent.length).toBeLessThanOrEqual(6);
  expect(sent[0]).toEqual({ kind: "target", x: 0 });
  expect(sent.at(-1)).toEqual({ kind: "target", x: 49 });
});

it("stays below 20 commands in a second when somebody hammers on the keys", () => {
  const { controls, timer, take } = start();
  for (let time = 0; time < 1000; time += 10) {
    if (time % 20 === 0) controls.press("ArrowLeft");
    else controls.release("ArrowLeft");
    timer.pass(10);
  }
  const sent = take();
  expect(sent.length).toBeLessThan(20);
  expect(sent.at(-1)).toEqual(STOP);
});

it("changes between keys and pointer at any time", () => {
  const { controls, take } = start();
  controls.point(100);
  controls.press("KeyD");
  expect(take()).toEqual([{ kind: "target", x: 100 }, RIGHT]);
  // A trembling mouse does not disturb a held key.
  controls.point(101);
  expect(take()).toEqual([]);
  controls.release("KeyD");
  controls.point(200);
  expect(take().at(-1)).toEqual({ kind: "target", x: 200 });
});

it("sends nothing during a pause, and tells afterwards what the player does then", () => {
  const { controls, take, allow } = start();
  controls.press("ArrowLeft");
  expect(take()).toEqual([LEFT]);
  allow(false);
  controls.release("ArrowLeft");
  controls.point(50);
  expect(take()).toEqual([]);
  allow(true);
  controls.press("ArrowRight");
  expect(take()).toEqual([RIGHT]);
  controls.repeat();
  expect(take()).toEqual([RIGHT]);
  controls.release("ArrowRight");
  take();
  controls.repeat();
  expect(take()).toEqual([STOP]);
});
